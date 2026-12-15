-- Valgfritt «når/hvorfor»-notat på oppmøteregistreringer. Notatet føres
-- med et ekstratrykk i føringsflatene og vises på deltakerdetaljen.
-- Skriving går fortsatt kun via record_attendance-RPC-en; lese-RLS-en fra
-- 20261013090000_completion.sql dekker raden (og dermed kolonnen) uendret.

alter table public.attendance_records
add column absence_note text
  constraint attendance_records_absence_note_length
  check (absence_note is null or char_length(absence_note) <= 200);

-- Ny signatur med valgfritt notat. Gammel signatur droppes slik at
-- revoke/grant-flatene forblir entydige (ingen overloads).
drop function public.record_attendance(uuid, uuid, integer, integer, text);

create function public.record_attendance(
  target_enrollment_id uuid,
  target_session_id uuid,
  target_planned_minutes integer,
  target_present_minutes integer,
  target_reason text,
  target_absence_note text default null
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

  if target_planned_minutes is null
    or target_planned_minutes <= 0
    or target_present_minutes is null
    or target_present_minutes < 0
    or target_present_minutes > target_planned_minutes
    or nullif(btrim(target_reason), '') is null
    or char_length(coalesce(cleaned_note, '')) > 200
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
    actor_profile_id
  )
  on conflict (enrollment_id, session_id) do update
  set
    planned_minutes = excluded.planned_minutes,
    present_minutes = excluded.present_minutes,
    reason = excluded.reason,
    absence_note = excluded.absence_note,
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
      'absenceNote', cleaned_note
    )
  );

  return private.try_complete_enrollment(target_enrollment_id);
end;
$$;

revoke all on function public.record_attendance(uuid, uuid, integer, integer, text, text) from public, anon;
grant execute on function public.record_attendance(uuid, uuid, integer, integer, text, text) to authenticated;
