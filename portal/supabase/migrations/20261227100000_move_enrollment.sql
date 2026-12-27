-- Flytte en deltaker til et annet kurs på samme nivå.
-- Besluttet av Sivert 27.12.2026: alt følger med. Deltakeren er aktiv på det
-- nye kurset og står som «Flyttet» på det gamle, og begge kurslærerne ser det.
--
-- Påmeldingen beholder ID-en sin og bytter kurs, og radene under den pekes om
-- til tilsvarende tema, krav og samling på det nye kurset. Da følger vedlegg,
-- vurderinger og veileder med uten kopier. På det gamle kurset blir det
-- liggende en trukket påmelding med moved_to_course_run_id.

alter table public.enrollments
  add column moved_to_course_run_id uuid
    references public.course_runs(id) on delete restrict,
  -- En flyttet påmelding kan ikke gjenåpnes; deltakeren flyttes tilbake.
  add constraint enrollments_moved_is_withdrawn
    check (moved_to_course_run_id is null or status = 'withdrawn');

create index enrollments_moved_to_idx
  on public.enrollments (moved_to_course_run_id)
  where moved_to_course_run_id is not null;

-- Flyttingen endrer kurs på påmeldingen og på radene under i samme
-- transaksjon. Fremmednøklene må derfor kunne utsettes; ellers gjelder de
-- straks, som før.
do $$
declare
  item record;
begin
  for item in
    select conrelid::regclass as child, conname
    from pg_constraint
    where contype = 'f'
      and confrelid = 'public.enrollments'::regclass
      and array_length(confkey, 1) = 2
  loop
    execute format(
      'alter table %s alter constraint %I deferrable initially immediate',
      item.child, item.conname
    );
  end loop;
end;
$$;

-- Historikken er fortsatt uforanderlig, med ett unntak: move_enrollment setter
-- app.moving_enrollment for sin egen transaksjon. Klientene har ikke
-- skrivetilgang til tabellene og kan ikke sette verdien gjennom API-et.
do $$
declare
  item record;
begin
  for item in
    select tgrelid::regclass as child, tgname, tgfoid::regprocedure as handler
    from pg_trigger
    where not tgisinternal
      and (tgrelid, tgname) in (
        ('public.activity_completions'::regclass, 'activity_completions_reject_mutation'),
        ('public.quiz_attempts'::regclass, 'quiz_attempts_reject_mutation'),
        ('public.assignment_deadline_overrides'::regclass, 'assignment_deadline_overrides_reject_mutation'),
        ('public.practice_entries'::regclass, 'practice_entries_reject_mutation'),
        ('public.practice_submissions'::regclass, 'practice_submissions_protect_snapshot'),
        ('public.practice_requirement_events'::regclass, 'practice_requirement_events_reject_mutation'),
        ('public.exam_results'::regclass, 'exam_results_reject_mutation')
      )
  loop
    execute format('drop trigger %I on %s', item.tgname, item.child);
    execute format(
      'create trigger %I before update on %s for each row
       when (current_setting(''app.moving_enrollment'', true) is distinct from ''on'')
       execute function %s',
      item.tgname, item.child, item.handler
    );
    execute format(
      'create trigger %I before delete on %s for each row execute function %s',
      item.tgname || '_delete', item.child, item.handler
    );
  end loop;
end;
$$;

create function public.move_enrollment(
  target_enrollment_id uuid,
  target_course_run_id uuid
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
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
$$;

revoke all on function public.move_enrollment(uuid, uuid) from public, anon;
grant execute on function public.move_enrollment(uuid, uuid) to authenticated;
