-- Gyldig fravær og ekstra forsøk (besluttet av Sivert 29.12.2026).
-- Ved gyldig fravær teller ikke forsøket. Etter tre brukte forsøk er det stopp,
-- men administrator kan alltid åpne et ekstra. Begge gir forsøket tilbake med
-- en ny frist. Årsaken lagres ikke: den kan være en helseopplysning.

create table public.attempt_reopenings (
  id uuid primary key default gen_random_uuid(),
  enrollment_id uuid not null references public.enrollments (id) on delete cascade,
  activity_id uuid not null references public.activities (id) on delete cascade,
  kind text not null
    constraint attempt_reopenings_kind_valid check (kind in ('absence', 'extra')),
  attempt_number smallint not null
    constraint attempt_reopenings_attempt_valid check (attempt_number between 1 and 3),
  -- Leveringene i forsøket som ikke lenger teller.
  ignored_deliveries timestamptz[] not null default '{}',
  reopened_by uuid not null references public.profiles (id) on delete restrict,
  created_at timestamptz not null default now()
);
create index attempt_reopenings_lookup_idx
  on public.attempt_reopenings (enrollment_id, activity_id, created_at desc);
create index attempt_reopenings_activity_idx on public.attempt_reopenings (activity_id);
create index attempt_reopenings_reopened_by_idx on public.attempt_reopenings (reopened_by);
alter table public.attempt_reopenings enable row level security;
revoke all on public.attempt_reopenings from anon, authenticated;
grant select, insert, update, delete on public.attempt_reopenings to service_role;

create function private.attempt_deliveries(
  target_enrollment_id uuid,
  target_activity_id uuid
)
returns table (delivered_at timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select delivery.at
  from (
    select version.submitted_at
    from public.assignment_submissions as submission
    join public.assignment_submission_versions as version
      on version.submission_id = submission.id
    where submission.enrollment_id = target_enrollment_id
      and submission.activity_id = target_activity_id
    union all
    select submission.submitted_at
    from public.practice_submissions as submission
    where submission.enrollment_id = target_enrollment_id
      and submission.activity_id = target_activity_id
    union all
    -- Praksis som ligger hos mentoren, er levert.
    select max(link.created_at)
    from public.practice_supervisor_links as link
    where link.enrollment_id = target_enrollment_id
      and link.activity_id = target_activity_id
      and link.submits_practice
      and link.revoked_at is null
    having private.practice_signoff_pending(
      target_enrollment_id, target_activity_id)
    union all
    -- Eksamener administrator registrerer selv (DAT).
    select result.recorded_at
    from public.exam_results as result
    where result.enrollment_id = target_enrollment_id
      and result.activity_id = target_activity_id
      and not result.passed
  ) as delivery (at)
  where not exists (
    select 1 from public.attempt_reopenings as reopening
    where reopening.enrollment_id = target_enrollment_id
      and reopening.activity_id = target_activity_id
      and delivery.at = any (reopening.ignored_deliveries)
  )
$$;
revoke all on function private.attempt_deliveries(uuid, uuid)
  from public, anon, authenticated;

CREATE OR REPLACE FUNCTION private.attempt_state(target_enrollment_id uuid, target_activity_id uuid, at_time timestamp with time zone DEFAULT now())
 RETURNS TABLE(attempt smallint, deadline timestamp with time zone, deadlines timestamp with time zone[], pending boolean, exhausted boolean)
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
  attempt := least(next_attempt, 3);
  deadline := deadlines[attempt];
  return next;
end;
$function$;

create function public.reopen_attempt(
  target_enrollment_id uuid,
  target_activity_id uuid,
  target_deadline timestamptz,
  target_kind text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor_profile_id uuid := private.current_profile_id();
  enrollment_record public.enrollments%rowtype;
  target_path_id uuid;
  state record;
  reopened integer;
  next_attempt integer := 1;
  delivery timestamptz;
  ignored timestamptz[] := '{}';
  shift interval := '0';
  attempt integer;
begin
  if actor_profile_id is null or not private.is_administrator() then
    raise exception using errcode = '42501', message = 'ATTEMPT_REOPEN_FORBIDDEN';
  end if;
  if target_kind is null or target_kind not in ('absence', 'extra')
    or target_deadline is null or target_deadline <= clock_timestamp()
  then
    raise exception using errcode = '22023', message = 'ATTEMPT_REOPEN_INVALID';
  end if;

  select enrollment.* into enrollment_record
  from public.enrollments as enrollment
  where enrollment.id = target_enrollment_id
  for update;
  select activity.learning_path_id into target_path_id
  from public.activities as activity
  join public.learning_paths as path on path.id = activity.learning_path_id
  where activity.id = target_activity_id
    and path.course_run_id = enrollment_record.course_run_id;
  select * into state
  from private.attempt_state(target_enrollment_id, target_activity_id);

  if enrollment_record.status is distinct from 'active'
    or target_path_id is null
    or state.attempt is null
    or state.pending
    or (target_kind = 'extra' and not state.exhausted)
    or exists (
      select 1 from public.activity_completions as completion
      where completion.enrollment_id = target_enrollment_id
        and completion.activity_id = target_activity_id
        and private.activity_completion_is_active(completion.id)
    )
  then
    raise exception using errcode = '55000', message = 'ATTEMPT_REOPEN_STATE_INVALID';
  end if;

  -- Det siste forsøket som er brukt. Er ingen brukt, det som er i gang.
  reopened := case when state.exhausted then 3 else greatest(state.attempt - 1, 1) end;

  -- Samme telling som i attempt_state.
  for delivery in
    select item.delivered_at
    from private.attempt_deliveries(target_enrollment_id, target_activity_id) as item
    order by 1
  loop
    while next_attempt < 3 and state.deadlines[next_attempt] < delivery loop
      next_attempt := next_attempt + 1;
    end loop;
    if next_attempt >= reopened then ignored := ignored || delivery; end if;
    next_attempt := next_attempt + 1;
  end loop;

  insert into public.attempt_reopenings (
    enrollment_id, activity_id, kind, attempt_number, ignored_deliveries, reopened_by
  )
  values (
    target_enrollment_id, target_activity_id, target_kind, reopened, ignored,
    actor_profile_id
  );

  -- Går den nye fristen forbi den neste, flyttes de som følger, like langt.
  if reopened < 3 and target_deadline >= state.deadlines[reopened + 1] then
    shift := (target_deadline at time zone 'Europe/Oslo')
      - (state.deadlines[reopened] at time zone 'Europe/Oslo');
  end if;
  for attempt in reopened..3 loop
    exit when attempt > reopened and shift = interval '0';
    insert into public.assignment_deadline_overrides (
      enrollment_id, course_run_id, learning_path_id, activity_id, deadline,
      reason, granted_by, attempt_number
    )
    values (
      target_enrollment_id, enrollment_record.course_run_id, target_path_id,
      target_activity_id,
      case when attempt = reopened then target_deadline
        else ((state.deadlines[attempt] at time zone 'Europe/Oslo') + shift)
          at time zone 'Europe/Oslo'
      end,
      case target_kind when 'absence' then 'Gyldig fravær' else 'Ekstra forsøk' end,
      actor_profile_id, attempt
    );
  end loop;

  insert into public.audit_events (
    actor_profile_id, action, entity_type, entity_id, after_data
  )
  values (
    actor_profile_id, 'attempt.reopened', 'enrollment', target_enrollment_id::text,
    jsonb_build_object('activityId', target_activity_id, 'kind', target_kind,
      'attempt', reopened, 'deadline', target_deadline)
  );
end;
$$;
revoke all on function public.reopen_attempt(uuid, uuid, timestamptz, text)
  from public, anon;
grant execute on function public.reopen_attempt(uuid, uuid, timestamptz, text)
  to authenticated;

-- Sidene viser også om forsøket er gitt tilbake.
drop function public.list_enrollment_attempts(uuid[]);
create FUNCTION public.list_enrollment_attempts(target_enrollment_ids uuid[])
 RETURNS TABLE(enrollment_id uuid, activity_id uuid, kind text, attempt smallint, deadline timestamp with time zone, deadlines timestamp with time zone[], pending boolean, exhausted boolean, reopened text)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select enrollment.id, activity.id, activity.activity_type::text, state.attempt, state.deadline,
    state.deadlines, state.pending, state.exhausted,
    case when not state.pending and not state.exhausted then (
      select case when reopening.attempt_number = state.attempt then reopening.kind end
      from public.attempt_reopenings as reopening
      where reopening.enrollment_id = enrollment.id
        and reopening.activity_id = activity.id
      order by reopening.created_at desc
      limit 1
    ) end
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
$function$;

revoke all on function public.list_enrollment_attempts(uuid[]) from public, anon;
grant execute on function public.list_enrollment_attempts(uuid[])
  to authenticated, service_role;

-- Flyttes deltakeren til et annet kurs, følger dette med.
CREATE OR REPLACE FUNCTION public.move_enrollment(target_enrollment_id uuid, target_course_run_id uuid)
 RETURNS void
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
  if moving.status <> 'active' then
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

  select * into existing from public.enrollments
  where course_run_id = target_run.id and profile_id = moving.profile_id
  for update;
  if existing.id is not null and existing.moved_to_course_run_id is null then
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

  -- Alt arbeid må ha et sted å være. Er løpene for ulike, stoppes flyttingen
  -- før noe er endret.
  if exists (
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
  ) then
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
        not session_map ? attendance.session_id::text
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
  if existing.id is not null then
    update public.messages set enrollment_id = moving.id
    where enrollment_id = existing.id;
    delete from public.enrollments where id = existing.id;
  end if;

  update public.enrollments set
    course_run_id = target_run.id,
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

  update public.activity_completions set
    course_run_id = target_run.id, learning_path_id = target_path,
    activity_id = (activity_map ->> activity_id::text)::uuid
  where enrollment_id = moving.id;
  update public.quiz_attempts set
    course_run_id = target_run.id, learning_path_id = target_path,
    activity_id = (activity_map ->> activity_id::text)::uuid,
    quiz_definition_id = (quiz_map ->> quiz_definition_id::text)::uuid
  where enrollment_id = moving.id;
  update public.assignment_submissions set
    course_run_id = target_run.id, learning_path_id = target_path,
    activity_id = (activity_map ->> activity_id::text)::uuid
  where enrollment_id = moving.id;
  update public.assignment_deadline_overrides set
    course_run_id = target_run.id, learning_path_id = target_path,
    activity_id = (activity_map ->> activity_id::text)::uuid
  where enrollment_id = moving.id;
  update public.practice_entries set
    course_run_id = target_run.id, learning_path_id = target_path,
    activity_id = (activity_map ->> activity_id::text)::uuid,
    requirement_id = (requirement_map ->> requirement_id::text)::uuid
  where enrollment_id = moving.id;
  update public.practice_submissions set
    course_run_id = target_run.id, learning_path_id = target_path,
    activity_id = (activity_map ->> activity_id::text)::uuid
  where enrollment_id = moving.id;
  update public.attempt_reopenings set
    activity_id = (activity_map ->> activity_id::text)::uuid
  where enrollment_id = moving.id;
  update public.exam_results set
    course_run_id = target_run.id, learning_path_id = target_path,
    activity_id = (activity_map ->> activity_id::text)::uuid
  where enrollment_id = moving.id;
  update public.practice_elective_choices set
    requirement_id = (requirement_map ->> requirement_id::text)::uuid
  where enrollment_id = moving.id;
  update public.practice_requirement_events set
    requirement_id = (requirement_map ->> requirement_id::text)::uuid
  where enrollment_id = moving.id;
  update public.practice_supervisor_links set
    activity_id = (activity_map ->> activity_id::text)::uuid
  where enrollment_id = moving.id;
  update public.practice_supervisor_confirmations set
    activity_id = (activity_map ->> activity_id::text)::uuid
  where enrollment_id = moving.id;
  update public.practice_attestors set course_run_id = target_run.id
  where enrollment_id = moving.id;
  update public.attendance_records set
    course_run_id = target_run.id,
    session_id = (session_map ->> session_id::text)::uuid
  where enrollment_id = moving.id;
  update public.course_session_selections set
    course_run_id = target_run.id,
    session_id = (session_map ->> session_id::text)::uuid
  where enrollment_id = moving.id;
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
      'courseRunId', target_run.id, 'markerEnrollmentId', marker_id)
  );

  -- Regner ut progresjonen på nytt. Er alt oppfylt, fullføres kurset.
  if target_path is not null then
    perform private.refresh_enrollment_progress(moving.id, target_path);
  end if;
end;
$function$;

-- Teksten på DAT sa at kurslæreren registrerer. Det gjør administrator nå.
update public.assignment_definitions
set instructions = replace(instructions,
  'Kurslæreren registrerer om testen', 'Administrator registrerer om testen')
where instructions like '%Kurslæreren registrerer om testen%';
