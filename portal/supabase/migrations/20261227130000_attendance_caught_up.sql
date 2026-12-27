-- Samling tatt igjen på et annet kurs (punkt 6).
-- Besluttet av Sivert 27.12.2026: kurslæreren på kurset der samlingen tas
-- igjen, fører det. Samlingen teller da fullt på deltakerens eget kurs.

alter table public.attendance_records
  -- Samlingen deltakeren var med på. Avlyses den, forsvinner føringen.
  add column caught_up_session_id uuid
    references public.course_sessions(id) on delete cascade,
  -- Navnet på den, siden deltakeren ikke har lesetilgang til det andre kurset.
  add column caught_up_at text,
  add constraint attendance_records_caught_up_valid check (
    (caught_up_session_id is null) = (caught_up_at is null)
    and (caught_up_session_id is null or present_minutes = planned_minutes)
  ),
  -- Én samling kan bare erstatte én samling per deltaker.
  add constraint attendance_records_caught_up_once
    unique (enrollment_id, caught_up_session_id);

create index attendance_records_caught_up_session_idx
  on public.attendance_records (caught_up_session_id)
  where caught_up_session_id is not null;

-- Flyttes deltakeren til kurset der samlingen ble tatt igjen, er det vanlig
-- oppmøte der.
create function private.clear_caught_up_on_own_course()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if exists (
    select 1 from public.course_sessions
    where id = new.caught_up_session_id
      and course_run_id = new.course_run_id
  ) then
    new.caught_up_session_id := null;
    new.caught_up_at := null;
  end if;
  return new;
end;
$$;

create trigger attendance_records_clear_caught_up
before update of course_run_id on public.attendance_records
for each row when (new.caught_up_session_id is not null)
execute function private.clear_caught_up_on_own_course();

create or replace function public.record_attendance(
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

  -- Ført av kurslæreren der samlingen ble tatt igjen: rettes bare der.
  if exists (
    select 1 from public.attendance_records
    where enrollment_id = target_enrollment_id
      and session_id = target_session_id
      and caught_up_session_id is not null
  ) then
    raise exception using
      errcode = '22023',
      message = 'ATTENDANCE_CAUGHT_UP_ELSEWHERE';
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

-- Samlingen, når den som spør kan føre oppmøte på den.
create function private.catch_up_host_session(target_session_id uuid)
returns public.course_sessions
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  host public.course_sessions%rowtype;
begin
  select * into host from public.course_sessions
  where id = target_session_id
    and is_required and session_type = 'regular';
  if host.id is null
    or private.current_profile_id() is null
    or not (
      private.is_administrator()
      or private.has_course_role(
        host.course_run_id,
        array['course_teacher', 'course_lead']::public.portal_role[]
      )
    )
  then
    raise exception using
      errcode = '42501', message = 'CATCH_UP_FORBIDDEN';
  end if;
  return host;
end;
$$;

-- Søk etter deltakere fra andre kurs på samme nivå. Gir bare navn, klubb, kurs
-- og samlingene som mangler, og krever minst tre tegn.
create function public.search_catch_up_participants(
  target_session_id uuid,
  search_text text
)
returns table (
  enrollment_id uuid,
  display_name text,
  club_name text,
  course_title text,
  sessions jsonb
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  host public.course_sessions%rowtype;
  needle text := lower(btrim(search_text));
  host_position bigint;
begin
  host := private.catch_up_host_session(target_session_id);
  if char_length(coalesce(needle, '')) < 3 then
    return;
  end if;

  select count(*) into host_position
  from public.course_sessions as session
  where session.course_run_id = host.course_run_id
    and session.is_required and session.session_type = 'regular'
    and (session.starts_at, session.sort_order)
      <= (host.starts_at, host.sort_order);

  return query
  select enrollment.id, profile.display_name, profile.club_name, run.title,
    coalesce((
      -- Samme samlingsnummer først: det er nesten alltid den som tas igjen.
      select jsonb_agg(
        jsonb_build_object('id', missed.id, 'title', missed.title)
        order by (missed.position = host_position) desc, missed.position
      )
      from (
        select session.id, session.title,
          row_number() over (
            order by session.starts_at, session.sort_order
          ) as position
        from public.course_sessions as session
        where session.course_run_id = run.id
          and session.is_required and session.session_type = 'regular'
      ) as missed
      where not exists (
        select 1 from public.attendance_records as attendance
        where attendance.enrollment_id = enrollment.id
          and attendance.session_id = missed.id
          and attendance.present_minutes = attendance.planned_minutes
      )
    ), '[]'::jsonb)
  from public.enrollments as enrollment
  join public.profiles as profile on profile.id = enrollment.profile_id
  join public.course_runs as run on run.id = enrollment.course_run_id
  where enrollment.status = 'active'
    and run.id <> host.course_run_id
    and run.template_id = (
      select template_id from public.course_runs where id = host.course_run_id
    )
    and position(needle in lower(profile.display_name)) > 0
    and not exists (
      select 1 from public.attendance_records as attendance
      where attendance.enrollment_id = enrollment.id
        and attendance.caught_up_session_id = host.id
    )
  order by profile.display_name, run.title
  limit 10;
end;
$$;

-- Deltakerne fra andre kurs som er ført på samlingen.
create function public.list_session_catch_ups(target_session_ids uuid[])
returns table (
  host_session_id uuid,
  enrollment_id uuid,
  display_name text,
  course_title text,
  session_title text
)
language sql
stable
security definer
set search_path = ''
as $$
  select host.id, attendance.enrollment_id, profile.display_name, run.title,
    missed.title
  from public.attendance_records as attendance
  join public.course_sessions as host
    on host.id = attendance.caught_up_session_id
  join public.course_sessions as missed on missed.id = attendance.session_id
  join public.enrollments as enrollment
    on enrollment.id = attendance.enrollment_id
  join public.profiles as profile on profile.id = enrollment.profile_id
  join public.course_runs as run on run.id = enrollment.course_run_id
  where host.id = any (target_session_ids)
    and (
      private.is_administrator()
      or private.has_course_role(
        host.course_run_id,
        array['course_teacher', 'course_lead']::public.portal_role[]
      )
    )
  order by profile.display_name;
$$;

create function public.record_catch_up(
  target_host_session_id uuid,
  target_enrollment_id uuid,
  target_session_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  host public.course_sessions%rowtype;
  missed public.course_sessions%rowtype;
  enrollment_record public.enrollments%rowtype;
  previous public.attendance_records%rowtype;
  attendance_id uuid;
  host_title text;
  own_minutes integer;
  planned integer;
begin
  host := private.catch_up_host_session(target_host_session_id);

  select * into enrollment_record from public.enrollments
  where id = target_enrollment_id for update;
  select * into missed from public.course_sessions
  where id = target_session_id;

  if enrollment_record.id is null
    or missed.id is null
    or enrollment_record.status <> 'active'
    or missed.course_run_id <> enrollment_record.course_run_id
    or missed.course_run_id = host.course_run_id
    or not missed.is_required
    or missed.session_type <> 'regular'
    or not exists (
      select 1
      from public.course_runs as own_run
      join public.course_runs as host_run
        on host_run.template_id = own_run.template_id
      where own_run.id = missed.course_run_id
        and host_run.id = host.course_run_id
    )
  then
    raise exception using errcode = '22023', message = 'CATCH_UP_INVALID';
  end if;

  select * into previous from public.attendance_records
  where enrollment_id = enrollment_record.id and session_id = missed.id;
  if previous.present_minutes = previous.planned_minutes
    or exists (
      select 1 from public.attendance_records
      where enrollment_id = enrollment_record.id
        and caught_up_session_id = host.id
    )
  then
    raise exception using
      errcode = '22023', message = 'CATCH_UP_ALREADY_RECORDED';
  end if;

  select title || ' · ' || host.title into host_title
  from public.course_runs where id = host.course_run_id;

  -- Samme regel som defaultPlannedMinutes i portalen: inntil fire timer
  -- teller sin egen varighet i hele timer, ellers 7 timer.
  own_minutes :=
    extract(epoch from missed.ends_at - missed.starts_at)::integer / 60;
  planned := coalesce(
    previous.planned_minutes,
    case when own_minutes <= 240
      then greatest(1, round(own_minutes / 60.0)::integer) * 60
      else 420
    end
  );

  insert into public.attendance_records (
    enrollment_id, course_run_id, session_id, planned_minutes,
    present_minutes, reason, caught_up_session_id, caught_up_at, recorded_by
  )
  values (
    enrollment_record.id, missed.course_run_id, missed.id, planned,
    planned, 'Tatt igjen på et annet kurs', host.id, host_title,
    private.current_profile_id()
  )
  on conflict (enrollment_id, session_id) do update
  set
    present_minutes = excluded.present_minutes,
    reason = excluded.reason,
    absence_note = null,
    caught_up_session_id = excluded.caught_up_session_id,
    caught_up_at = excluded.caught_up_at,
    recorded_by = excluded.recorded_by,
    updated_at = now()
  returning id into attendance_id;

  insert into public.audit_events (
    actor_profile_id, action, entity_type, entity_id, before_data, after_data
  )
  values (
    private.current_profile_id(), 'attendance.caught_up', 'attendance_record',
    attendance_id::text,
    case when previous.id is not null then to_jsonb(previous) end,
    jsonb_build_object(
      'enrollmentId', enrollment_record.id,
      'sessionId', missed.id,
      'caughtUpSessionId', host.id
    )
  );

  return private.try_complete_enrollment(enrollment_record.id);
end;
$$;

-- Retter en feilføring. Samlingen står da som ikke ført på eget kurs.
create function public.remove_catch_up(
  target_host_session_id uuid,
  target_enrollment_id uuid
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  host public.course_sessions%rowtype;
  removed public.attendance_records%rowtype;
begin
  host := private.catch_up_host_session(target_host_session_id);

  -- Er kurset fullført på grunnlag av føringen, må admin se på det.
  delete from public.attendance_records as attendance
  using public.enrollments as enrollment
  where attendance.enrollment_id = target_enrollment_id
    and attendance.caught_up_session_id = host.id
    and enrollment.id = attendance.enrollment_id
    and enrollment.status = 'active'
  returning attendance.* into removed;
  if removed.id is null then
    raise exception using errcode = '22023', message = 'CATCH_UP_NOT_REMOVABLE';
  end if;

  insert into public.audit_events (
    actor_profile_id, action, entity_type, entity_id, before_data
  )
  values (
    private.current_profile_id(), 'attendance.catch_up_removed',
    'attendance_record', removed.id::text, to_jsonb(removed)
  );
end;
$$;

revoke all on function private.clear_caught_up_on_own_course() from public, anon, authenticated;
revoke all on function private.catch_up_host_session(uuid) from public, anon, authenticated;
revoke all on function public.search_catch_up_participants(uuid, text) from public, anon;
revoke all on function public.list_session_catch_ups(uuid[]) from public, anon;
revoke all on function public.record_catch_up(uuid, uuid, uuid) from public, anon;
revoke all on function public.remove_catch_up(uuid, uuid) from public, anon;
grant execute on function public.search_catch_up_participants(uuid, text) to authenticated;
grant execute on function public.list_session_catch_ups(uuid[]) to authenticated;
grant execute on function public.record_catch_up(uuid, uuid, uuid) to authenticated;
grant execute on function public.remove_catch_up(uuid, uuid) to authenticated;
