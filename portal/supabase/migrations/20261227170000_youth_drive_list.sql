-- Ungdomsdriven: valget hentes fra den egne påmeldingslista i Checkin (Sivert
-- 27.12.2026). Samlingen er felles for alle Trener 1-kursene i året, så lista
-- og oppmøtet føres samlet av utdanningsansvarlig.

create or replace function private.course_completion_evaluation(target_enrollment_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  enrollment_record public.enrollments%rowtype;
  published_path_count integer;
  progress_percentage smallint;
  progress_met boolean;
  required_session_count integer;
  recorded_session_count integer;
  planned_minutes integer;
  present_minutes integer;
  attendance_ratio numeric;
  attendance_display_percentage integer;
  attendance_override boolean;
  attendance_met boolean;
  required_practice_count integer;
  completed_practice_count integer;
  practice_met boolean;
  youth_drive_absent boolean;
  missing text[] := array[]::text[];
  admin_tasks text[] := array[]::text[];
  existing_certificate_id uuid;
begin
  select enrollment.*
  into enrollment_record
  from public.enrollments as enrollment
  where enrollment.id = target_enrollment_id;

  if enrollment_record.id is null then
    raise exception using
      errcode = '22023',
      message = 'COMPLETION_ENROLLMENT_NOT_FOUND';
  end if;

  select
    count(*)::integer,
    coalesce(min(progress.percentage), 0)::smallint
  into published_path_count, progress_percentage
  from public.learning_paths as learning_path
  left join public.enrollment_progress as progress
    on progress.learning_path_id = learning_path.id
    and progress.enrollment_id = target_enrollment_id
  where learning_path.course_run_id = enrollment_record.course_run_id
    and learning_path.status = 'published';

  progress_met := published_path_count > 0 and progress_percentage = 100;

  select count(*)::integer
  into required_session_count
  from public.course_sessions as session
  where session.course_run_id = enrollment_record.course_run_id
    and session.is_required
    and session.session_type = 'regular';

  select
    count(*)::integer,
    coalesce(sum(attendance.planned_minutes), 0)::integer,
    coalesce(sum(attendance.present_minutes), 0)::integer
  into recorded_session_count, planned_minutes, present_minutes
  from public.attendance_records as attendance
  join public.course_sessions as session
    on session.id = attendance.session_id
    and session.course_run_id = attendance.course_run_id
    and session.is_required
    and session.session_type = 'regular'
  where attendance.enrollment_id = target_enrollment_id;

  attendance_ratio := case
    when planned_minutes = 0 then 0
    else present_minutes::numeric / planned_minutes::numeric
  end;
  attendance_display_percentage := round(attendance_ratio * 100)::integer;

  select exists (
    select 1
    from public.completion_overrides as completion_override
    where completion_override.enrollment_id = target_enrollment_id
      and completion_override.gate_code = 'attendance'
  )
  into attendance_override;

  attendance_met := attendance_override or (
    required_session_count > 0
    and recorded_session_count = required_session_count
    and attendance_ratio >= 0.8
  );

  select count(*)::integer
  into required_practice_count
  from public.activities as activity
  join public.learning_paths as learning_path
    on learning_path.id = activity.learning_path_id
    and learning_path.course_run_id = enrollment_record.course_run_id
    and learning_path.status = 'published'
  where activity.required
    and activity.activity_type = 'practice';

  select count(*)::integer
  into completed_practice_count
  from public.activities as activity
  join public.learning_paths as learning_path
    on learning_path.id = activity.learning_path_id
    and learning_path.course_run_id = enrollment_record.course_run_id
    and learning_path.status = 'published'
  join public.activity_completions as completion
    on completion.activity_id = activity.id
    and completion.enrollment_id = target_enrollment_id
  join public.activity_completion_states as completion_state
    on completion_state.completion_id = completion.id
    and completion_state.is_active
  where activity.required
    and activity.activity_type = 'practice';

  practice_met := required_practice_count > 0
    and completed_practice_count = required_practice_count;

  -- Bare ført fravær gir faktura. Manglende føring er ikke fravær.
  select exists (
    select 1
    from public.course_session_selections as selection
    join public.course_sessions as session
      on session.id = selection.session_id
      and session.session_type = 'youth_drive'
    join public.attendance_records as attendance
      on attendance.enrollment_id = selection.enrollment_id
      and attendance.session_id = selection.session_id
      and attendance.present_minutes = 0
    where selection.enrollment_id = target_enrollment_id
  )
  into youth_drive_absent;

  if not progress_met then missing := array_append(missing, 'progress'); end if;
  if not attendance_met then missing := array_append(missing, 'attendance'); end if;
  if not practice_met then missing := array_append(missing, 'practice'); end if;

  if youth_drive_absent then
    admin_tasks := array_append(admin_tasks, 'invoice_youth_drive_difference');
  end if;

  select certificate.id
  into existing_certificate_id
  from public.certificates as certificate
  where certificate.enrollment_id = target_enrollment_id;

  return jsonb_build_object(
    'complete', cardinality(missing) = 0,
    'missing', to_jsonb(missing),
    'adminTasks', to_jsonb(admin_tasks),
    'progressPercentage', progress_percentage,
    'attendanceRawRatio', attendance_ratio,
    'attendanceDisplayPercentage', attendance_display_percentage,
    'attendanceOverride', attendance_override,
    'practiceApproved', practice_met,
    'certificateId', existing_certificate_id
  );
end;
$$;

-- Kursene i året som har Ungdomsdriven, med samlingen.
create function private.youth_drive_sessions(target_year integer)
returns table (course_run_id uuid, session_id uuid)
language sql
stable
security definer
set search_path = ''
as $$
  select distinct on (run.id) run.id, session.id
  from public.course_runs as run
  join public.course_sessions as session
    on session.course_run_id = run.id
    and session.session_type = 'youth_drive'
  where run.start_year = target_year
  order by run.id, session.starts_at, session.id;
$$;

revoke all on function private.youth_drive_sessions(integer)
  from public, anon, authenticated;

-- Sammenligner lista med deltakerne på e-post. Uten `apply_changes` skrives
-- ingenting, så forhåndsvisningen og lagringen er samme regel.
create function public.register_youth_drive_list(
  target_year integer,
  target_emails text[],
  remove_missing boolean default false,
  apply_changes boolean default false
)
returns table (
  email text,
  display_name text,
  course_title text,
  status text
)
language plpgsql
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  actor_profile_id uuid := private.current_profile_id();
  outcome jsonb;
begin
  if actor_profile_id is null or not private.is_administrator() then
    raise exception using errcode = '42501', message = 'YOUTH_DRIVE_FORBIDDEN';
  end if;
  if target_emails is null or cardinality(target_emails) > 5000 then
    raise exception using errcode = '22023', message = 'YOUTH_DRIVE_LIST_INVALID';
  end if;
  if not exists (select 1 from private.youth_drive_sessions(target_year)) then
    raise exception using errcode = '22023', message = 'YOUTH_DRIVE_YEAR_INVALID';
  end if;

  with listed as (
    select distinct lower(btrim(item)) as email
    from unnest(target_emails) as item
    where btrim(item) <> ''
  ),
  matched as (
    select distinct on (listed.email) listed.email, enrollment.id as enrollment_id,
      profile.display_name, run.title, drive.course_run_id, drive.session_id
    from listed
    left join public.profiles as profile
      on profile.normalized_email = listed.email
    left join (
      public.enrollments as enrollment
      join private.youth_drive_sessions(target_year) as drive
        on drive.course_run_id = enrollment.course_run_id
      join public.course_runs as run on run.id = enrollment.course_run_id
    )
      on enrollment.profile_id = profile.id
      and enrollment.status in ('active', 'completed')
    order by listed.email, (enrollment.status = 'active') desc nulls last,
      enrollment.id
  ),
  current_selections as (
    select selection.enrollment_id, selection.session_id,
      profile.normalized_email, profile.display_name, run.title,
      exists (
        select 1 from public.attendance_records as attendance
        where attendance.enrollment_id = selection.enrollment_id
          and attendance.session_id = selection.session_id
      ) as has_attendance
    from public.course_session_selections as selection
    join private.youth_drive_sessions(target_year) as drive
      on drive.session_id = selection.session_id
    join public.enrollments as enrollment
      on enrollment.id = selection.enrollment_id
    join public.profiles as profile on profile.id = enrollment.profile_id
    join public.course_runs as run on run.id = enrollment.course_run_id
  ),
  result as (
    select matched.email, matched.display_name, matched.title,
      case
        when matched.enrollment_id is null then 'ikke_funnet'
        when exists (
          select 1 from current_selections as existing
          where existing.enrollment_id = matched.enrollment_id
        ) then 'uendret'
        else 'ny'
      end as status,
      matched.enrollment_id, matched.session_id, matched.course_run_id
    from matched
    union all
    -- Ført oppmøte beholdes, også når personen er borte fra lista.
    select existing.normalized_email, existing.display_name, existing.title,
      'mangler', existing.enrollment_id, existing.session_id, null
    from current_selections as existing
    where not existing.has_attendance
      and not exists (
        select 1 from matched
        where matched.enrollment_id = existing.enrollment_id
      )
  )
  select coalesce(jsonb_agg(to_jsonb(result)), '[]'::jsonb)
  into outcome from result;

  if apply_changes then
    insert into public.course_session_selections (
      enrollment_id, course_run_id, session_id, source, recorded_by
    )
    select (item ->> 'enrollment_id')::uuid, (item ->> 'course_run_id')::uuid,
      (item ->> 'session_id')::uuid, 'checkin', actor_profile_id
    from jsonb_array_elements(outcome) as item
    where item ->> 'status' = 'ny'
    on conflict do nothing;

    if remove_missing then
      delete from public.course_session_selections as selection
      using jsonb_array_elements(outcome) as item
      where item ->> 'status' = 'mangler'
        and selection.enrollment_id = (item ->> 'enrollment_id')::uuid
        and selection.session_id = (item ->> 'session_id')::uuid;
      delete from public.completion_admin_tasks as task
      using jsonb_array_elements(outcome) as item
      where item ->> 'status' = 'mangler'
        and task.enrollment_id = (item ->> 'enrollment_id')::uuid
        and task.task_code = 'invoice_youth_drive_difference'
        and task.status = 'pending';
    end if;

    insert into public.audit_events (
      actor_profile_id, action, entity_type, entity_id, after_data
    )
    values (
      actor_profile_id, 'youth_drive.list_registered', 'youth_drive',
      target_year::text,
      (
        select jsonb_build_object(
          'added', count(*) filter (where item ->> 'status' = 'ny'),
          'notFound', count(*) filter (where item ->> 'status' = 'ikke_funnet'),
          'removed', case when remove_missing
            then count(*) filter (where item ->> 'status' = 'mangler') else 0 end
        )
        from jsonb_array_elements(outcome) as item
      )
    );
  end if;

  return query
  select item ->> 'email', item ->> 'display_name', item ->> 'title',
    item ->> 'status'
  from jsonb_array_elements(outcome) as item
  order by item ->> 'display_name' nulls first, item ->> 'email';
end;
$$;

-- Oppmøtet for alle som er vist på siden. Fravær stanser ikke kurset, men gir
-- en faktura-oppgave; rettes fraværet, forsvinner den hvis den ikke er sendt.
create function public.record_youth_drive_attendance(
  target_year integer,
  present_enrollment_ids uuid[],
  absent_enrollment_ids uuid[]
)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  participant record;
  recorded integer := 0;
  requested uuid[] := coalesce(present_enrollment_ids, '{}')
    || coalesce(absent_enrollment_ids, '{}');
begin
  if private.current_profile_id() is null or not private.is_administrator() then
    raise exception using errcode = '42501', message = 'YOUTH_DRIVE_FORBIDDEN';
  end if;

  for participant in
    select selection.enrollment_id, selection.course_run_id, selection.session_id,
      selection.enrollment_id = any (coalesce(present_enrollment_ids, '{}'))
        as present,
      attendance.present_minutes
    from public.course_session_selections as selection
    join private.youth_drive_sessions(target_year) as drive
      on drive.session_id = selection.session_id
    left join public.attendance_records as attendance
      on attendance.enrollment_id = selection.enrollment_id
      and attendance.session_id = selection.session_id
    where selection.enrollment_id = any (requested)
  loop
    recorded := recorded + 1;

    if participant.present_minutes is null
      or (participant.present_minutes > 0) <> participant.present
    then
      -- Samlingen teller ikke mot oppmøtekravet; timetallet er bare møtt/ikke.
      perform public.record_attendance(
        participant.enrollment_id, participant.session_id, 420,
        case when participant.present then 420 else 0 end, 'Ungdomsdriven'
      );
    end if;

    if participant.present then
      delete from public.completion_admin_tasks
      where enrollment_id = participant.enrollment_id
        and task_code = 'invoice_youth_drive_difference'
        and status = 'pending';
    else
      insert into public.completion_admin_tasks (
        enrollment_id, course_run_id, task_code
      )
      values (
        participant.enrollment_id, participant.course_run_id,
        'invoice_youth_drive_difference'
      )
      on conflict (enrollment_id, task_code) do nothing;
    end if;
  end loop;

  return recorded;
end;
$$;

revoke all on function public.register_youth_drive_list(
  integer, text[], boolean, boolean
) from public, anon, authenticated;
grant execute on function public.register_youth_drive_list(
  integer, text[], boolean, boolean
) to authenticated;
revoke all on function public.record_youth_drive_attendance(
  integer, uuid[], uuid[]
) from public, anon, authenticated;
grant execute on function public.record_youth_drive_attendance(
  integer, uuid[], uuid[]
) to authenticated;

-- Studenten ser Ungdomsdriven bare når den er valgt, på alle sider og i
-- kalenderen. De andre rollene ser samlingen som før.
create function private.has_selected_session(target_session_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.course_session_selections as selection
    join public.enrollments as enrollment
      on enrollment.id = selection.enrollment_id
    where selection.session_id = target_session_id
      and enrollment.profile_id = private.current_profile_id()
  );
$$;

revoke all on function private.has_selected_session(uuid) from public, anon;
grant execute on function private.has_selected_session(uuid) to authenticated;

drop policy course_sessions_scoped_select on public.course_sessions;
create policy course_sessions_scoped_select
on public.course_sessions
for select
to authenticated
using (
  (select private.is_administrator())
  or (select private.has_global_role('editor'::public.portal_role))
  or (
    private.is_enrolled(course_run_id)
    and (session_type = 'regular' or private.has_selected_session(id))
  )
  or private.has_course_role(
    course_run_id,
    array['course_teacher', 'course_lead']::public.portal_role[]
  )
);
