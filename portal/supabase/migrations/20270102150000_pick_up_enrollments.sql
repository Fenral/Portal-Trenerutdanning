-- Hente opp deltakere som ikke ble ferdige (besluttet av Sivert 02.01.2027).
-- Den som slutter, og den som mangler noe når kurset er over, kan fullføre på
-- et senere kurs med progresjonen i behold, i inntil tre år. Den som har
-- strøket på tredje forsøk, merkes; resten avgjøres manuelt.

-- Egne frister fra det gamle kurset er ute når det nye begynner. De skal ikke
-- bruke opp forsøk der.
CREATE OR REPLACE FUNCTION private.attempt_deadlines(target_enrollment_id uuid, target_activity_id uuid)
 RETURNS timestamp with time zone[]
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select array_agg(
    coalesce(
      (
        select deadline_override.deadline
        from public.assignment_deadline_overrides as deadline_override
        where deadline_override.enrollment_id = target_enrollment_id
          and deadline_override.activity_id = target_activity_id
          and deadline_override.attempt_number = course.attempt
          -- En egen frist fra et tidligere kurs gjelder ikke på det nye.
          and deadline_override.deadline >= (
            select run.starts_on::timestamp at time zone 'Europe/Oslo'
            from public.activities as activity
            join public.learning_paths as path
              on path.id = activity.learning_path_id
            join public.course_runs as run on run.id = path.course_run_id
            where activity.id = target_activity_id
          )
        order by deadline_override.created_at desc, deadline_override.id desc
        limit 1
      ),
      course.deadline
    )
    order by course.attempt
  )
  from (
    select attempt.number as attempt, attempt.deadline
    from public.assignment_definitions as definition
    cross join lateral (values
      (1, definition.default_deadline),
      (2, definition.second_deadline),
      (3, definition.third_deadline)
    ) as attempt (number, deadline)
    where definition.activity_id = target_activity_id
    union all
    -- Praksisfristen er en dato og gjelder ut dagen i norsk tid.
    select attempt.number,
      (attempt.day + time '23:59') at time zone 'Europe/Oslo'
    from public.practice_definitions as definition
    cross join lateral (values
      (1, definition.deadline_on),
      (2, definition.next_review_on),
      (3, definition.third_deadline_on)
    ) as attempt (number, day)
    where definition.activity_id = target_activity_id
  ) as course
$function$;

-- failed: det tredje forsøket er levert og ikke godkjent. Skilles fra den som
-- har brukt opp forsøkene uten å levere.
drop function private.attempt_state(uuid, uuid, timestamptz);
CREATE FUNCTION private.attempt_state(target_enrollment_id uuid, target_activity_id uuid, at_time timestamp with time zone DEFAULT now())
 RETURNS TABLE(attempt smallint, deadline timestamp with time zone, deadlines timestamp with time zone[], pending boolean, exhausted boolean, failed boolean)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  next_attempt integer := 1;
  last_attempt integer := 0;
  delivered_at timestamptz;
begin
  deadlines := private.attempt_deadlines(target_enrollment_id, target_activity_id);
  if deadlines is null then return; end if;

  pending := exists (
      select 1 from public.assignment_submissions as submission
      where submission.enrollment_id = target_enrollment_id
        and submission.activity_id = target_activity_id
        and submission.status in ('submitted', 'approved', 'graded')
    ) or exists (
      select 1 from public.practice_submissions as submission
      where submission.enrollment_id = target_enrollment_id
        and submission.activity_id = target_activity_id
        and submission.status <> 'revision_required'
        and submission.version_number = (
          select max(other.version_number)
          from public.practice_submissions as other
          where other.enrollment_id = target_enrollment_id
            and other.activity_id = target_activity_id
        )
    ) or private.practice_signoff_pending(target_enrollment_id, target_activity_id);

  for delivered_at in
    select delivery.delivered_at
    from private.attempt_deliveries(target_enrollment_id, target_activity_id)
      as delivery
    order by 1
  loop
    while next_attempt < 3 and deadlines[next_attempt] < delivered_at loop
      next_attempt := next_attempt + 1;
    end loop;
    last_attempt := least(next_attempt, 3);
    next_attempt := next_attempt + 1;
  end loop;

  if pending then
    next_attempt := greatest(last_attempt, 1);
  else
    while next_attempt <= 3 and deadlines[next_attempt] < at_time loop
      next_attempt := next_attempt + 1;
    end loop;
  end if;

  exhausted := next_attempt > 3 and not exists (
    select 1 from public.activity_completions as completion
    where completion.enrollment_id = target_enrollment_id
      and completion.activity_id = target_activity_id
      and private.activity_completion_is_active(completion.id)
  );
  failed := exhausted and last_attempt = 3;
  attempt := least(next_attempt, 3);
  deadline := deadlines[attempt];
  return next;
end;
$function$;
revoke all on function private.attempt_state(uuid, uuid, timestamptz)
  from public, anon, authenticated;

drop function public.list_enrollment_attempts(uuid[]);
create function public.list_enrollment_attempts(target_enrollment_ids uuid[])
returns table (
  enrollment_id uuid,
  activity_id uuid,
  kind text,
  attempt smallint,
  deadline timestamptz,
  deadlines timestamptz[],
  pending boolean,
  exhausted boolean,
  reopened text,
  failed boolean
)
language sql
stable
security definer
set search_path = ''
as $$
  select enrollment.id, activity.id, activity.activity_type::text, state.attempt, state.deadline,
    state.deadlines, state.pending, state.exhausted,
    case when not state.pending and not state.exhausted then (
      select case when reopening.attempt_number = state.attempt then reopening.kind end
      from public.attempt_reopenings as reopening
      where reopening.enrollment_id = enrollment.id
        and reopening.activity_id = activity.id
      order by reopening.created_at desc
      limit 1
    ) end,
    state.failed
  from public.enrollments as enrollment
  join public.learning_paths as path
    on path.course_run_id = enrollment.course_run_id
  join public.activities as activity
    on activity.learning_path_id = path.id
    and activity.activity_type in ('assignment', 'practice')
  cross join lateral private.attempt_state(enrollment.id, activity.id) as state
  where enrollment.id = any (target_enrollment_ids)
    and (
      (select auth.role()) = 'service_role'
      or enrollment.profile_id = (select private.current_profile_id())
      or (select private.is_administrator())
      or private.has_course_role(
        enrollment.course_run_id,
        array['course_teacher', 'course_lead']::public.portal_role[])
    )
$$;
revoke all on function public.list_enrollment_attempts(uuid[]) from public, anon;
grant execute on function public.list_enrollment_attempts(uuid[])
  to authenticated, service_role;

-- Gammel progresjon gjelder i tre år fra sluttdatoen på kurset den ble
-- oppnådd på, regnet til det nye kurset starter. Er deltakeren flyttet før,
-- teller det første kurset.
create function private.enrollment_progress_expired(
  target_profile_id uuid,
  source_course_run_id uuid,
  next_starts_on date
)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  with recursive visited (course_run_id) as (
    select source_course_run_id
    union
    select marker.course_run_id
    from visited
    join public.enrollments as marker
      on marker.moved_to_course_run_id = visited.course_run_id
      and marker.profile_id = target_profile_id
  )
  select min(run.ends_on) + interval '3 years' < next_starts_on
  from visited
  join public.course_runs as run on run.id = visited.course_run_id
$$;
revoke all on function private.enrollment_progress_expired(uuid, uuid, date)
  from public, anon, authenticated;

-- Flyttingen fra 27.12.2026, nå felles for «Flytt til» og «Hent opp».
CREATE FUNCTION private.transfer_enrollment(
  target_enrollment_id uuid,
  target_course_run_id uuid,
  -- Hentes opp fra et tidligere år: den som har sluttet, blir aktiv igjen, og
  -- arbeid som ikke finnes på det nye kurset, blir liggende på det gamle.
  picking_up boolean
)
 -- Titlene på det som ble liggende igjen.
 RETURNS text[]
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  actor_profile_id uuid := private.current_profile_id();
  moving public.enrollments%rowtype;
  source_run public.course_runs%rowtype;
  target_run public.course_runs%rowtype;
  existing public.enrollments%rowtype;
  target_path uuid;
  activity_map jsonb;
  requirement_map jsonb;
  quiz_map jsonb;
  session_map jsonb;
  dropped_attendance jsonb;
  old_messages uuid[];
  marker_id uuid;
  source_activities uuid[];
  source_requirements uuid[];
  left_behind text[] := '{}';
begin
  if actor_profile_id is null or not private.is_administrator() then
    raise exception using
      errcode = '42501', message = 'ENROLLMENT_MOVE_FORBIDDEN';
  end if;

  select * into moving from public.enrollments
  where id = target_enrollment_id for update;
  if moving.id is null then
    raise exception using errcode = '22023', message = 'ENROLLMENT_NOT_FOUND';
  end if;
  if moving.moved_to_course_run_id is not null
    or not (moving.status = 'active'
      or (picking_up and moving.status = 'withdrawn'))
  then
    raise exception using
      errcode = '22023', message = 'ENROLLMENT_MOVE_NOT_ACTIVE';
  end if;

  select * into source_run from public.course_runs
  where id = moving.course_run_id;
  select * into target_run from public.course_runs
  where id = target_course_run_id for update;
  if target_run.id is null
    or target_run.id = source_run.id
    or target_run.template_id <> source_run.template_id
  then
    raise exception using
      errcode = '22023', message = 'ENROLLMENT_MOVE_TARGET_INVALID';
  end if;
  if private.enrollment_progress_expired(
    moving.profile_id, source_run.id, target_run.starts_on)
  then
    raise exception using
      errcode = '22023', message = 'ENROLLMENT_MOVE_EXPIRED';
  end if;

  select * into existing from public.enrollments
  where course_run_id = target_run.id and profile_id = moving.profile_id
  for update;
  if not picking_up
    and existing.id is not null and existing.moved_to_course_run_id is null
  then
    raise exception using
      errcode = '22023', message = 'ENROLLMENT_MOVE_ALREADY_THERE';
  end if;

  select id into target_path from public.learning_paths
  where course_run_id = target_run.id and status = 'published';

  -- Løpene er kopier av hverandre uten felles ID-er. Aktivitetene parres på
  -- type og tittel; like titler parres i rekkefølge.
  with numbered as (
    select activity.id, path.course_run_id, activity.activity_type,
      lower(btrim(activity.title)) as title,
      row_number() over (
        partition by path.id, activity.activity_type, lower(btrim(activity.title))
        order by module.sort_order, activity.sort_order, activity.id
      ) as position
    from public.activities as activity
    join public.learning_paths as path on path.id = activity.learning_path_id
    join public.modules as module on module.id = activity.module_id
    where path.course_run_id = source_run.id or path.id = target_path
  )
  select coalesce(jsonb_object_agg(source.id, target.id), '{}'::jsonb)
  into activity_map
  from numbered as source
  join numbered as target
    on target.course_run_id = target_run.id
    and target.activity_type = source.activity_type
    and target.title = source.title
    and target.position = source.position
  where source.course_run_id = source_run.id;

  with numbered as (
    select id, activity_id, kind, lower(btrim(title)) as title,
      row_number() over (
        partition by activity_id, kind, lower(btrim(title)) order by sort_order, id
      ) as position
    from public.practice_requirements
  )
  select coalesce(jsonb_object_agg(source.id, target.id), '{}'::jsonb)
  into requirement_map
  from numbered as source
  join numbered as target
    on target.activity_id = (activity_map ->> source.activity_id::text)::uuid
    and target.kind = source.kind
    and target.title = source.title
    and target.position = source.position
  where activity_map ? source.activity_id::text;

  -- Prøven med samme revisjon, ellers den nyeste på aktiviteten.
  select coalesce(jsonb_object_agg(source.id, (
    select target.id from public.quiz_definitions as target
    where target.activity_id = (activity_map ->> source.activity_id::text)::uuid
    order by (target.revision_number = source.revision_number) desc,
      target.revision_number desc
    limit 1
  )), '{}'::jsonb)
  into quiz_map
  from public.quiz_definitions as source
  where activity_map ? source.activity_id::text;

  select coalesce(array_agg(activity.id), '{}') into source_activities
  from public.activities as activity
  join public.learning_paths as path on path.id = activity.learning_path_id
  where path.course_run_id = source_run.id;
  select coalesce(array_agg(id), '{}') into source_requirements
  from public.practice_requirements
  where activity_id = any (source_activities);

  -- Alt arbeid må ha et sted å være. Er løpene for ulike, stoppes flyttingen
  -- før noe er endret. Hentes noen opp fra et tidligere år, kan pensum og krav
  -- være endret siden sist; da må bare det nye tas (Sivert 02.01.2027).
  if picking_up and target_path is null then
    raise exception using
      errcode = '22023', message = 'ENROLLMENT_MOVE_PATH_MISSING';
  end if;
  if not picking_up and (exists (
    select 1 from (
      select activity_id from public.activity_completions where enrollment_id = moving.id
      union all
      select activity_id from public.assignment_submissions where enrollment_id = moving.id
      union all
      select activity_id from public.assignment_deadline_overrides where enrollment_id = moving.id
      union all
      select activity_id from public.practice_entries where enrollment_id = moving.id
      union all
      select activity_id from public.practice_submissions where enrollment_id = moving.id
      union all
      select activity_id from public.exam_results where enrollment_id = moving.id
      union all
      select activity_id from public.attempt_reopenings where enrollment_id = moving.id
      union all
      select activity_id from public.practice_supervisor_links where enrollment_id = moving.id
      union all
      select activity_id from public.practice_supervisor_confirmations where enrollment_id = moving.id
    ) as used
    where not activity_map ? used.activity_id::text
  ) or exists (
    select 1 from public.quiz_attempts
    where enrollment_id = moving.id
      and quiz_map ->> quiz_definition_id::text is null
  ) or exists (
    select 1 from (
      select requirement_id from public.practice_entries where enrollment_id = moving.id
      union all
      select requirement_id from public.practice_elective_choices where enrollment_id = moving.id
      union all
      select requirement_id from public.practice_requirement_events where enrollment_id = moving.id
    ) as used
    where used.requirement_id is not null
      and not requirement_map ? used.requirement_id::text
  )) then
    raise exception using
      errcode = '22023', message = 'ENROLLMENT_MOVE_PATH_MISMATCH';
  end if;

  -- Samling 1 er samling 1: samme type, samme nummer i datorekkefølge.
  with numbered as (
    select id, course_run_id, session_type, is_required, starts_at,
      row_number() over (
        partition by course_run_id, session_type, is_required
        order by starts_at, sort_order, id
      ) as position
    from public.course_sessions
    where course_run_id in (source_run.id, target_run.id)
  )
  select coalesce(jsonb_object_agg(source.id, target.id), '{}'::jsonb)
  into session_map
  from numbered as source
  join numbered as target
    on target.course_run_id = target_run.id
    and target.session_type = source.session_type
    and target.is_required = source.is_required
    and target.position = source.position
  where source.course_run_id = source_run.id;

  set constraints all deferred;
  perform set_config('app.moving_enrollment', 'on', true);

  -- Fullt fravær følger ikke med til en samling som ikke har vært: å ta den
  -- der er ofte grunnen til at deltakeren flytter. Oppmøte uten tilsvarende
  -- samling har heller ingen plass. Begge deler bevares i revisjonssporet.
  with removed as (
    delete from public.attendance_records as attendance
    where attendance.enrollment_id = moving.id
      and (
        (not picking_up and not session_map ? attendance.session_id::text)
        or (
          attendance.present_minutes = 0
          and (
            select starts_at from public.course_sessions
            where id = (session_map ->> attendance.session_id::text)::uuid
          ) > now()
        )
      )
    returning *
  )
  select coalesce(jsonb_agg(to_jsonb(removed)), '[]'::jsonb)
  into dropped_attendance from removed;
  delete from public.course_session_selections
  where enrollment_id = moving.id and not session_map ? session_id::text;
  delete from public.enrollment_progress where enrollment_id = moving.id;

  -- Meldingene blir på kurset de ble skrevet på: den gamle kurslæreren
  -- beholder samtalen, og den nye ser den ikke.
  select coalesce(array_agg(id), '{}') into old_messages
  from public.messages where enrollment_id = moving.id;

  -- Flyttes deltakeren tilbake, tar påmeldingen over for markøren som lå igjen.
  -- Det samme gjelder når deltakeren alt er meldt på det nye kurset med
  -- påmeldingslista, men ikke har begynt: da er det bare én påmelding igjen.
  if existing.id is not null then
    update public.messages set enrollment_id = moving.id
    where enrollment_id = existing.id;
    if existing.moved_to_course_run_id is not null then
      -- Det som ble liggende igjen sist, er på plass igjen.
      update public.activity_completions set enrollment_id = moving.id
      where enrollment_id = existing.id;
      update public.quiz_attempts set enrollment_id = moving.id
      where enrollment_id = existing.id;
      update public.assignment_submissions set enrollment_id = moving.id
      where enrollment_id = existing.id;
      update public.assignment_deadline_overrides set enrollment_id = moving.id
      where enrollment_id = existing.id;
      update public.practice_entries set enrollment_id = moving.id
      where enrollment_id = existing.id;
      update public.practice_submissions set enrollment_id = moving.id
      where enrollment_id = existing.id;
      update public.attempt_reopenings set enrollment_id = moving.id
      where enrollment_id = existing.id;
      update public.exam_results set enrollment_id = moving.id
      where enrollment_id = existing.id;
      update public.practice_supervisor_links set enrollment_id = moving.id
      where enrollment_id = existing.id;
      update public.practice_supervisor_confirmations set enrollment_id = moving.id
      where enrollment_id = existing.id;
      update public.practice_elective_choices set enrollment_id = moving.id
      where enrollment_id = existing.id;
      update public.practice_requirement_events set enrollment_id = moving.id
      where enrollment_id = existing.id;
      update public.attendance_records set enrollment_id = moving.id
      where enrollment_id = existing.id;
    else
      delete from public.enrollment_contacts
      where enrollment_id = moving.id and exists (
        select 1 from public.enrollment_contacts where enrollment_id = existing.id
      );
      update public.enrollment_contacts set enrollment_id = moving.id
      where enrollment_id = existing.id;
      update public.practice_supervisors set enrollment_id = moving.id
      where enrollment_id = existing.id and not exists (
        select 1 from public.practice_supervisors where enrollment_id = moving.id
      );
      update public.course_session_selections set enrollment_id = moving.id
      where enrollment_id = existing.id;
      update public.outbox_events
      set payload = jsonb_set(payload, '{enrollmentId}', to_jsonb(moving.id::text))
      where payload ->> 'enrollmentId' = existing.id::text;
    end if;
    begin
      delete from public.enrollments where id = existing.id;
    exception when foreign_key_violation or restrict_violation then
      raise exception using
        errcode = '22023', message = 'ENROLLMENT_MOVE_ALREADY_THERE';
    end;
  end if;

  update public.enrollments set
    course_run_id = target_run.id,
    status = 'active',
    status_changed_at = case when moving.status = 'active'
      then moving.status_changed_at else now() end,
    status_reason = 'Flyttet fra ' || source_run.title
  where id = moving.id;

  insert into public.enrollments (
    course_run_id, profile_id, status, status_reason, moved_to_course_run_id
  )
  values (
    source_run.id, moving.profile_id, 'withdrawn',
    'Flyttet til ' || target_run.title, target_run.id
  )
  returning id into marker_id;

  update public.messages set enrollment_id = marker_id
  where id = any (old_messages);

  if picking_up then
    select coalesce(array_agg(distinct activity.title order by activity.title), '{}')
    into left_behind
    from public.activities as activity
    where activity.id = any (source_activities)
      and not activity_map ? activity.id::text
      and (
        exists (
          select 1 from public.activity_completions as completion
          where completion.enrollment_id = moving.id
            and completion.activity_id = activity.id
        ) or exists (
          select 1 from public.assignment_submissions as submission
          where submission.enrollment_id = moving.id
            and submission.activity_id = activity.id
        ) or exists (
          select 1 from public.practice_entries as entry
          where entry.enrollment_id = moving.id
            and entry.activity_id = activity.id
        )
      );

    update public.activity_completions set enrollment_id = marker_id
    where enrollment_id = moving.id
      and activity_id = any (source_activities)
      and not activity_map ? activity_id::text;
    update public.quiz_attempts set enrollment_id = marker_id
    where enrollment_id = moving.id
      and activity_id = any (source_activities)
      and quiz_map ->> quiz_definition_id::text is null;
    update public.assignment_submissions set enrollment_id = marker_id
    where enrollment_id = moving.id
      and activity_id = any (source_activities)
      and not activity_map ? activity_id::text;
    update public.assignment_deadline_overrides set enrollment_id = marker_id
    where enrollment_id = moving.id
      and activity_id = any (source_activities)
      and not activity_map ? activity_id::text;
    update public.practice_entries set enrollment_id = marker_id
    where enrollment_id = moving.id
      and activity_id = any (source_activities)
      and (not activity_map ? activity_id::text
        or (requirement_id is not null
          and not requirement_map ? requirement_id::text));
    update public.practice_submissions set enrollment_id = marker_id
    where enrollment_id = moving.id
      and activity_id = any (source_activities)
      and not activity_map ? activity_id::text;
    update public.attempt_reopenings set enrollment_id = marker_id
    where enrollment_id = moving.id
      and activity_id = any (source_activities)
      and not activity_map ? activity_id::text;
    update public.exam_results set enrollment_id = marker_id
    where enrollment_id = moving.id
      and activity_id = any (source_activities)
      and not activity_map ? activity_id::text;
    update public.practice_supervisor_links set enrollment_id = marker_id
    where enrollment_id = moving.id
      and activity_id = any (source_activities)
      and not activity_map ? activity_id::text;
    update public.practice_supervisor_confirmations set enrollment_id = marker_id
    where enrollment_id = moving.id
      and activity_id = any (source_activities)
      and not activity_map ? activity_id::text;
    update public.practice_elective_choices set enrollment_id = marker_id
    where enrollment_id = moving.id
      and requirement_id = any (source_requirements)
      and not requirement_map ? requirement_id::text;
    update public.practice_requirement_events set enrollment_id = marker_id
    where enrollment_id = moving.id
      and requirement_id = any (source_requirements)
      and not requirement_map ? requirement_id::text;
    update public.attendance_records set enrollment_id = marker_id
    where enrollment_id = moving.id
      and course_run_id = source_run.id
      and not session_map ? session_id::text;
  end if;

  update public.activity_completions set
    course_run_id = target_run.id, learning_path_id = target_path,
    activity_id = (activity_map ->> activity_id::text)::uuid
  where enrollment_id = moving.id
    and activity_id = any (source_activities);
  update public.quiz_attempts set
    course_run_id = target_run.id, learning_path_id = target_path,
    activity_id = (activity_map ->> activity_id::text)::uuid,
    quiz_definition_id = (quiz_map ->> quiz_definition_id::text)::uuid
  where enrollment_id = moving.id
    and activity_id = any (source_activities);
  update public.assignment_submissions set
    course_run_id = target_run.id, learning_path_id = target_path,
    activity_id = (activity_map ->> activity_id::text)::uuid
  where enrollment_id = moving.id
    and activity_id = any (source_activities);
  update public.assignment_deadline_overrides set
    course_run_id = target_run.id, learning_path_id = target_path,
    activity_id = (activity_map ->> activity_id::text)::uuid
  where enrollment_id = moving.id
    and activity_id = any (source_activities);
  update public.practice_entries set
    course_run_id = target_run.id, learning_path_id = target_path,
    activity_id = (activity_map ->> activity_id::text)::uuid,
    requirement_id = (requirement_map ->> requirement_id::text)::uuid
  where enrollment_id = moving.id
    and activity_id = any (source_activities);
  update public.practice_submissions set
    course_run_id = target_run.id, learning_path_id = target_path,
    activity_id = (activity_map ->> activity_id::text)::uuid
  where enrollment_id = moving.id
    and activity_id = any (source_activities);
  update public.attempt_reopenings set
    activity_id = (activity_map ->> activity_id::text)::uuid
  where enrollment_id = moving.id
    and activity_id = any (source_activities);
  update public.exam_results set
    course_run_id = target_run.id, learning_path_id = target_path,
    activity_id = (activity_map ->> activity_id::text)::uuid
  where enrollment_id = moving.id
    and activity_id = any (source_activities);
  update public.practice_elective_choices set
    requirement_id = (requirement_map ->> requirement_id::text)::uuid
  where enrollment_id = moving.id
    and requirement_id = any (source_requirements);
  update public.practice_requirement_events set
    requirement_id = (requirement_map ->> requirement_id::text)::uuid
  where enrollment_id = moving.id
    and requirement_id = any (source_requirements);
  update public.practice_supervisor_links set
    activity_id = (activity_map ->> activity_id::text)::uuid
  where enrollment_id = moving.id
    and activity_id = any (source_activities);
  update public.practice_supervisor_confirmations set
    activity_id = (activity_map ->> activity_id::text)::uuid
  where enrollment_id = moving.id
    and activity_id = any (source_activities);
  update public.practice_attestors set course_run_id = target_run.id
  where enrollment_id = moving.id;
  update public.attendance_records set
    course_run_id = target_run.id,
    session_id = (session_map ->> session_id::text)::uuid
  where enrollment_id = moving.id
    and course_run_id = source_run.id;
  update public.course_session_selections set
    course_run_id = target_run.id,
    session_id = (session_map ->> session_id::text)::uuid
  where enrollment_id = moving.id
    and course_run_id = source_run.id;
  update public.university_requirements set course_run_id = target_run.id
  where enrollment_id = moving.id;
  update public.completion_overrides set course_run_id = target_run.id
  where enrollment_id = moving.id;
  update public.completion_admin_tasks set course_run_id = target_run.id
  where enrollment_id = moving.id;

  perform set_config('app.moving_enrollment', 'off', true);
  set constraints all immediate;

  insert into public.audit_events (
    actor_profile_id, action, entity_type, entity_id, before_data, after_data
  )
  values (
    actor_profile_id, 'enrollment.moved', 'enrollment', moving.id::text,
    jsonb_build_object(
      'courseRunId', source_run.id, 'removedAttendance', dropped_attendance),
    jsonb_build_object(
      'courseRunId', target_run.id, 'markerEnrollmentId', marker_id,
      'pickedUp', picking_up, 'leftBehind', to_jsonb(left_behind))
  );

  -- Regner ut progresjonen på nytt. Er alt oppfylt, fullføres kurset.
  if target_path is not null then
    perform private.refresh_enrollment_progress(moving.id, target_path);
  end if;
  return left_behind;
end;
$function$;
revoke all on function private.transfer_enrollment(uuid, uuid, boolean)
  from public, anon, authenticated;

create or replace function public.move_enrollment(
  target_enrollment_id uuid,
  target_course_run_id uuid
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.transfer_enrollment(
    target_enrollment_id, target_course_run_id, false);
end;
$$;
revoke all on function public.move_enrollment(uuid, uuid) from public, anon;
grant execute on function public.move_enrollment(uuid, uuid) to authenticated;

-- Svarer med titlene på det som ikke finnes på det nye kurset.
create function public.pick_up_enrollment(
  target_enrollment_id uuid,
  target_course_run_id uuid
)
returns text[]
language plpgsql
security definer
set search_path = ''
as $$
begin
  return private.transfer_enrollment(
    target_enrollment_id, target_course_run_id, true);
end;
$$;
revoke all on function public.pick_up_enrollment(uuid, uuid) from public, anon;
grant execute on function public.pick_up_enrollment(uuid, uuid) to authenticated;

-- Hvem som kan hentes opp til et kurs: samme nivå, startet tidligere, og enten
-- sluttet eller ikke ferdig da kurset var over.
create function public.list_unfinished_enrollments(target_course_run_id uuid)
returns table (
  enrollment_id uuid,
  name text,
  club text,
  course_run_id uuid,
  course_title text,
  course_year integer,
  ends_on date,
  quit boolean,
  attendance_met boolean,
  attendance_recorded boolean,
  attendance_percentage integer,
  pensum_done integer,
  pensum_total integer,
  practice_met boolean,
  missing_exams text[],
  failed_exams text[],
  open_until timestamptz,
  expired boolean,
  other_course text
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if private.current_profile_id() is null or not private.is_administrator() then
    raise exception using
      errcode = '42501', message = 'UNFINISHED_ENROLLMENTS_FORBIDDEN';
  end if;

  return query
  select enrollment.id, profile.display_name, profile.club_name, run.id,
    run.title, run.start_year::integer, run.ends_on,
    enrollment.status = 'withdrawn',
    not coalesce(evaluation.result -> 'missing' ? 'attendance', true),
    exists (
      select 1 from public.attendance_records as attendance
      where attendance.enrollment_id = enrollment.id
    ),
    coalesce(floor((evaluation.result ->> 'attendanceRawRatio')::numeric * 100), 0)::integer,
    work.pensum_done, work.pensum_total, work.practice_met,
    work.missing_exams, work.failed_exams, work.open_until,
    private.enrollment_progress_expired(profile.id, run.id, target.starts_on),
    (
      select other_run.title
      from public.enrollments as other
      join public.course_runs as other_run on other_run.id = other.course_run_id
      where other.profile_id = profile.id
        and other.status = 'active'
        and other.id <> enrollment.id
        and other.course_run_id <> target.id
        and other_run.ends_on >= (now() at time zone 'Europe/Oslo')::date
      order by other_run.ends_on desc
      limit 1
    )
  from public.course_runs as target
  join public.course_runs as run
    on run.template_id = target.template_id
    and run.starts_on < target.starts_on
  join public.enrollments as enrollment
    on enrollment.course_run_id = run.id
    and enrollment.moved_to_course_run_id is null
    and (enrollment.status = 'withdrawn'
      or (enrollment.status = 'active'
        and run.ends_on < (now() at time zone 'Europe/Oslo')::date))
  join public.profiles as profile
    on profile.id = enrollment.profile_id
    and profile.normalized_email not like '%@anonymisert.invalid'
  cross join lateral (
    select private.course_completion_evaluation(enrollment.id) as result
  ) as evaluation
  cross join lateral (
    select
      (count(*) filter (where item.pensum and item.done))::integer as pensum_done,
      (count(*) filter (where item.pensum))::integer as pensum_total,
      coalesce(bool_and(item.done) filter (where item.type = 'practice'), true)
        as practice_met,
      coalesce(array_agg(item.title order by item.position)
        filter (where item.type = 'assignment' and not item.done), '{}')
        as missing_exams,
      coalesce(array_agg(item.title order by item.position)
        filter (where item.failed), '{}') as failed_exams,
      max(item.deadlines[3]) filter (
        where not item.done and not item.exhausted and item.deadlines[3] > now()
      ) as open_until
    from (
      select activity.title, activity.activity_type::text as type,
        activity.activity_type not in ('assignment', 'practice') as pensum,
        row_number() over (order by module.sort_order, activity.sort_order, activity.id)
          as position,
        exists (
          select 1 from public.activity_completions as completion
          where completion.enrollment_id = enrollment.id
            and completion.activity_id = activity.id
            and private.activity_completion_is_active(completion.id)
        ) as done,
        state.deadlines, state.exhausted, state.failed
      from public.learning_paths as path
      join public.activities as activity
        on activity.learning_path_id = path.id and activity.required
      join public.modules as module on module.id = activity.module_id
      left join lateral private.attempt_state(enrollment.id, activity.id) as state
        on activity.activity_type in ('assignment', 'practice')
      where path.course_run_id = run.id and path.status = 'published'
    ) as item
  ) as work
  where target.id = target_course_run_id
    and not (evaluation.result ->> 'complete')::boolean
    -- Nivået er fullført på et annet kurs, eller deltakeren har diplom.
    and not exists (
      select 1 from public.certificates as certificate
      join public.enrollments as finished on finished.id = certificate.enrollment_id
      join public.course_runs as finished_run on finished_run.id = finished.course_run_id
      where finished.profile_id = profile.id
        and finished_run.template_id = target.template_id
    )
  order by run.ends_on desc, run.title, profile.display_name;
end;
$$;
revoke all on function public.list_unfinished_enrollments(uuid) from public, anon;
grant execute on function public.list_unfinished_enrollments(uuid) to authenticated;
