-- Universitetet er ute av Trener 2 og Trener 3 (Sivert 27.12.2026) og er ikke
-- lenger et krav for diplom.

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
  youth_drive_selected boolean;
  youth_drive_attended boolean;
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

  select exists (
    select 1
    from public.course_session_selections as selection
    join public.course_sessions as session
      on session.id = selection.session_id
      and session.session_type = 'youth_drive'
    where selection.enrollment_id = target_enrollment_id
  )
  into youth_drive_selected;

  select exists (
    select 1
    from public.course_session_selections as selection
    join public.course_sessions as session
      on session.id = selection.session_id
      and session.session_type = 'youth_drive'
    join public.attendance_records as attendance
      on attendance.enrollment_id = selection.enrollment_id
      and attendance.session_id = selection.session_id
      and attendance.present_minutes > 0
    where selection.enrollment_id = target_enrollment_id
  )
  into youth_drive_attended;

  if not progress_met then missing := array_append(missing, 'progress'); end if;
  if not attendance_met then missing := array_append(missing, 'attendance'); end if;
  if not practice_met then missing := array_append(missing, 'practice'); end if;

  if youth_drive_selected and not youth_drive_attended then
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

drop function public.set_university_completion(uuid, boolean, text);

-- Tabellen står igjen som historikk: sammenslåing av personer leser den.
-- Ingen kan lese eller skrive den gjennom portalen.
drop policy university_requirements_self_or_staff_select
  on public.university_requirements;
revoke all on table public.university_requirements from anon, authenticated;

-- De som bare manglet universitetet, er ferdige nå.
do $$
declare
  item record;
begin
  for item in
    select id from public.enrollments where status = 'active'
  loop
    perform private.try_complete_enrollment(item.id);
  end loop;
end;
$$;
