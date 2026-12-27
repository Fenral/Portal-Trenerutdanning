-- Samling tatt igjen på et annet kurs (punkt 6). Deltakerens egen kurslærer
-- fører hvor den er tatt igjen. Da teller samlingen som fullt oppmøte.

alter table public.attendance_records
add column caught_up_at text
  constraint attendance_records_caught_up_at_valid
  check (
    caught_up_at is null
    or (
      char_length(btrim(caught_up_at)) between 1 and 200
      and present_minutes = planned_minutes
    )
  );

-- Ny signatur; den gamle droppes så det bare finnes én.
drop function public.record_attendance(uuid, uuid, integer, integer, text, text);

create function public.record_attendance(
  target_enrollment_id uuid,
  target_session_id uuid,
  target_planned_minutes integer,
  target_present_minutes integer,
  target_reason text,
  target_absence_note text default null,
  target_caught_up_at text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor_profile_id uuid;
  enrollment_record public.enrollments%rowtype;
  session_record public.course_sessions%rowtype;
  attendance_id uuid;
  cleaned_note text;
  cleaned_place text;
begin
  actor_profile_id := private.current_profile_id();

  select enrollment.*
  into enrollment_record
  from public.enrollments as enrollment
  where enrollment.id = target_enrollment_id;

  select session.*
  into session_record
  from public.course_sessions as session
  where session.id = target_session_id;

  if actor_profile_id is null
    or enrollment_record.id is null
    or session_record.id is null
    or enrollment_record.course_run_id <> session_record.course_run_id
    or not (
      private.is_administrator()
      or private.has_course_role(
        enrollment_record.course_run_id,
        array['course_teacher', 'course_lead']::public.portal_role[]
      )
    )
  then
    raise exception using
      errcode = '42501',
      message = 'ATTENDANCE_RECORD_FORBIDDEN';
  end if;

  cleaned_note := nullif(btrim(target_absence_note), '');
  cleaned_place := nullif(btrim(target_caught_up_at), '');

  if target_planned_minutes is null
    or target_planned_minutes <= 0
    or target_present_minutes is null
    or target_present_minutes < 0
    or target_present_minutes > target_planned_minutes
    or nullif(btrim(target_reason), '') is null
    or char_length(coalesce(cleaned_note, '')) > 200
    or char_length(coalesce(cleaned_place, '')) > 200
    or (
      cleaned_place is not null
      and target_present_minutes <> target_planned_minutes
    )
  then
    raise exception using
      errcode = '22023',
      message = 'ATTENDANCE_RECORD_INVALID';
  end if;

  insert into public.attendance_records (
    enrollment_id,
    course_run_id,
    session_id,
    planned_minutes,
    present_minutes,
    reason,
    absence_note,
    caught_up_at,
    recorded_by
  )
  values (
    target_enrollment_id,
    enrollment_record.course_run_id,
    target_session_id,
    target_planned_minutes,
    target_present_minutes,
    btrim(target_reason),
    cleaned_note,
    cleaned_place,
    actor_profile_id
  )
  on conflict (enrollment_id, session_id) do update
  set
    planned_minutes = excluded.planned_minutes,
    present_minutes = excluded.present_minutes,
    reason = excluded.reason,
    absence_note = excluded.absence_note,
    caught_up_at = excluded.caught_up_at,
    recorded_by = excluded.recorded_by,
    updated_at = now()
  returning id into attendance_id;

  insert into public.audit_events (
    actor_profile_id,
    action,
    entity_type,
    entity_id,
    reason,
    after_data
  )
  values (
    actor_profile_id,
    'attendance.recorded',
    'attendance_record',
    attendance_id::text,
    btrim(target_reason),
    jsonb_build_object(
      'enrollmentId', target_enrollment_id,
      'sessionId', target_session_id,
      'plannedMinutes', target_planned_minutes,
      'presentMinutes', target_present_minutes,
      'absenceNote', cleaned_note,
      'caughtUpAt', cleaned_place
    )
  );

  return private.try_complete_enrollment(target_enrollment_id);
end;
$$;

revoke all on function public.record_attendance(uuid, uuid, integer, integer, text, text, text) from public, anon;
grant execute on function public.record_attendance(uuid, uuid, integer, integer, text, text, text) to authenticated;
