-- Timer per samling (Sivert 02.01.2027). Før talte hver samling over fire
-- timer 7 timer, også fredag til søndag. Nå setter administrator timene når
-- kurset settes opp, og kan rette dem etterpå. Tomt felt = regelen som før, så
-- kurs som alt er i gang, ikke endrer seg før noen har bestemt det.
alter table public.course_sessions
  add column planned_minutes integer
    constraint course_sessions_planned_minutes_valid check (
      planned_minutes is null
      or (planned_minutes between 60 and 5940 and planned_minutes % 60 = 0)
    );

-- Samme regel som plannedMinutesFor i portalen: satt verdi først, ellers
-- teller en samling på inntil fire timer sin egen lengde, og alle andre 7.
create function private.session_planned_minutes(session public.course_sessions)
returns integer
language sql
stable
set search_path = ''
as $$
  select coalesce(
    session.planned_minutes,
    case
      when extract(epoch from session.ends_at - session.starts_at) <= 14400
      then greatest(
        1,
        round(extract(epoch from session.ends_at - session.starts_at) / 3600)
      )::integer * 60
      else 420
    end
  )
$$;

revoke all on function private.session_planned_minutes(public.course_sessions)
  from public, anon, authenticated;

-- Endres timene etter at oppmøte er ført, regnes føringene om: den som var til
-- stede hele samlingen, er det fortsatt, og den som manglet tre timer, mangler
-- fortsatt tre. Ellers ville samme samling telt ulikt for to deltakere.
create function public.set_session_hours(
  target_session_id uuid,
  target_hours integer
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor_profile_id uuid := private.require_session_administrator();
  session_record public.course_sessions%rowtype;
  new_minutes integer := target_hours * 60;
  recalculated integer;
  enrollment_id uuid;
begin
  select * into session_record
  from public.course_sessions where id = target_session_id for update;
  if session_record.id is null then
    raise exception using
      errcode = '22023', message = 'COURSE_SESSION_NOT_FOUND';
  end if;
  if target_hours is null or target_hours not between 1 and 99 then
    raise exception using
      errcode = '22023', message = 'COURSE_SESSION_HOURS_INVALID';
  end if;
  if session_record.planned_minutes is not distinct from new_minutes then
    return;
  end if;

  update public.course_sessions
  set planned_minutes = new_minutes
  where id = target_session_id;

  update public.attendance_records
  set
    present_minutes = case
      when present_minutes = 0 then 0
      else greatest(0, new_minutes - (planned_minutes - present_minutes))
    end,
    planned_minutes = new_minutes,
    updated_at = now()
  where session_id = target_session_id
    and planned_minutes <> new_minutes;
  get diagnostics recalculated = row_count;

  insert into public.audit_events (
    actor_profile_id, action, entity_type, entity_id, before_data, after_data
  )
  values (
    actor_profile_id, 'course_session.hours_set', 'course_session',
    target_session_id::text,
    jsonb_build_object('plannedMinutes', session_record.planned_minutes),
    jsonb_build_object(
      'plannedMinutes', new_minutes, 'recalculatedRecords', recalculated
    )
  );

  if recalculated = 0 then return; end if;
  for enrollment_id in
    select id from public.enrollments
    where course_run_id = session_record.course_run_id and status = 'active'
  loop
    perform private.try_complete_enrollment(enrollment_id);
  end loop;
end;
$$;

revoke all on function public.set_session_hours(uuid, integer)
  from public, anon;
grant execute on function public.set_session_hours(uuid, integer)
  to authenticated;

-- Timene følger med når kurset opprettes. Kurset blir også aktivt med en gang:
-- før ble alle kurs laget i portalen stående som kladd. Ingenting endret det,
-- så de manglet på Oversikt og fikk verken påminnelser eller purringer.
create or replace function public.create_course_run_with_sessions(
  target_template_id uuid,
  target_title text,
  target_start_year smallint,
  target_location_name text,
  target_starts_on date,
  target_ends_on date,
  target_sessions jsonb,
  target_lead_profile_id uuid,
  target_correlation_id uuid
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor_profile_id uuid;
  new_course_run_id uuid := gen_random_uuid();
  session_payload jsonb;
  session_order bigint;
  session_starts_at timestamptz;
  session_ends_at timestamptz;
  session_type_value text;
  session_is_required boolean;
  session_planned_minutes integer;
begin
  actor_profile_id := private.current_profile_id();

  if actor_profile_id is null or not private.is_administrator() then
    raise exception using
      errcode = '42501',
      message = 'COURSE_CREATE_FORBIDDEN';
  end if;

  if jsonb_typeof(target_sessions) <> 'array'
    or jsonb_array_length(target_sessions) = 0
    or jsonb_array_length(target_sessions) > 24
  then
    raise exception using
      errcode = '22023',
      message = 'COURSE_SESSIONS_INVALID';
  end if;

  if target_ends_on < target_starts_on then
    raise exception using
      errcode = '22023',
      message = 'COURSE_DATE_INVALID';
  end if;

  insert into public.course_runs (
    id,
    template_id,
    title,
    start_year,
    location_name,
    starts_on,
    ends_on,
    status
  )
  values (
    new_course_run_id,
    target_template_id,
    btrim(target_title),
    target_start_year,
    nullif(btrim(target_location_name), ''),
    target_starts_on,
    target_ends_on,
    'active'
  );

  for session_payload, session_order in
    select item.value, item.ordinality
    from jsonb_array_elements(target_sessions) with ordinality as item(value, ordinality)
  loop
    if session_payload ->> 'title' is null
      or session_payload ->> 'startsAt' is null
      or session_payload ->> 'endsAt' is null
    then
      raise exception using
        errcode = '22023',
        message = 'COURSE_SESSION_FIELDS_REQUIRED';
    end if;

    session_starts_at := (session_payload ->> 'startsAt')::timestamptz;
    session_ends_at := (session_payload ->> 'endsAt')::timestamptz;
    session_type_value := coalesce(
      session_payload ->> 'sessionType',
      'regular'
    );
    session_is_required := coalesce(
      (session_payload ->> 'isRequired')::boolean,
      true
    );

    if session_ends_at <= session_starts_at then
      raise exception using
        errcode = '22023',
        message = 'COURSE_SESSION_DATE_INVALID';
    end if;

    if session_type_value not in ('regular', 'youth_drive') then
      raise exception using
        errcode = '22023',
        message = 'COURSE_SESSION_TYPE_INVALID';
    end if;

    -- Timene samlingen teller i oppmøtet. Utelatt = standardregelen.
    session_planned_minutes := (session_payload ->> 'plannedMinutes')::integer;
    if session_planned_minutes is not null
      and (session_planned_minutes not between 60 and 5940
        or session_planned_minutes % 60 <> 0)
    then
      raise exception using
        errcode = '22023',
        message = 'COURSE_SESSION_HOURS_INVALID';
    end if;

    insert into public.course_sessions (
      course_run_id,
      title,
      starts_at,
      ends_at,
      location_text,
      sort_order,
      session_type,
      is_required,
      planned_minutes
    )
    values (
      new_course_run_id,
      btrim(session_payload ->> 'title'),
      session_starts_at,
      session_ends_at,
      nullif(btrim(session_payload ->> 'locationText'), ''),
      session_order::smallint,
      session_type_value,
      session_is_required,
      session_planned_minutes
    );
  end loop;

  -- Kursleder er valgfri: uten den opprettes kurset uten lederrolle, og
  -- oppsettlista på kurssiden ber administrator tildele en.
  if target_lead_profile_id is not null then
    insert into public.role_assignments (
      profile_id,
      role,
      course_run_id,
      granted_by
    )
    values (
      target_lead_profile_id,
      'course_lead',
      new_course_run_id,
      actor_profile_id
    );
  end if;

  insert into public.audit_events (
    actor_profile_id,
    action,
    entity_type,
    entity_id,
    correlation_id,
    after_data
  )
  values (
    actor_profile_id,
    'course.created',
    'course_run',
    new_course_run_id::text,
    target_correlation_id,
    jsonb_build_object(
      'templateId', target_template_id,
      'startYear', target_start_year,
      'sessionCount', jsonb_array_length(target_sessions),
      'hasLead', target_lead_profile_id is not null
    )
  );

  return new_course_run_id;
end;
$$;


update public.course_runs set status = 'active'
where status = 'draft' and title !~ ' · mal$';

-- En samling som tas igjen på et annet kurs, teller timene den selv har.
create or replace function public.record_catch_up(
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
  missed public.course_sessions%rowtype;
  planned integer;
begin
  perform private.catch_up_host_session(target_host_session_id);
  perform public.plan_catch_up(
    target_host_session_id, target_enrollment_id, target_session_id
  );

  select * into missed from public.course_sessions
  where id = target_session_id;
  planned := coalesce(
    (
      select planned_minutes from public.attendance_records
      where enrollment_id = target_enrollment_id
        and session_id = target_session_id
    ),
    private.session_planned_minutes(missed)
  );
  return public.record_attendance(
    target_enrollment_id, target_session_id, planned, planned,
    'Tatt igjen på et annet kurs'
  );
end;
$$;


create or replace function public.list_session_catch_ups(target_session_ids uuid[])
returns table (
  host_session_id uuid,
  enrollment_id uuid,
  display_name text,
  course_title text,
  session_title text,
  session_id uuid,
  session_starts_at timestamptz,
  session_ends_at timestamptz,
  host_title text,
  is_host boolean,
  recorded boolean,
  planned_minutes integer,
  present_minutes integer,
  absence_note text
)
language sql
stable
security definer
set search_path = ''
as $$
  select host.id, plan.enrollment_id, profile.display_name, run.title,
    missed.title, missed.id, missed.starts_at, missed.ends_at,
    host_run.title || ' · ' || host.title,
    host.id = any (target_session_ids),
    -- Fravær ført før avtalen teller ikke som ført.
    attendance.id is not null,
    coalesce(
      attendance.planned_minutes, private.session_planned_minutes(missed)
    ),
    attendance.present_minutes,
    attendance.absence_note
  from public.session_catch_ups as plan
  join public.course_sessions as host on host.id = plan.host_session_id
  join public.course_runs as host_run on host_run.id = host.course_run_id
  join public.course_sessions as missed on missed.id = plan.session_id
  join public.enrollments as enrollment on enrollment.id = plan.enrollment_id
  join public.profiles as profile on profile.id = enrollment.profile_id
  join public.course_runs as run on run.id = enrollment.course_run_id
  left join public.attendance_records as attendance
    on attendance.enrollment_id = plan.enrollment_id
    and attendance.session_id = plan.session_id
    and attendance.caught_up_session_id = plan.host_session_id
  where (host.id = any (target_session_ids)
      and (private.is_administrator() or private.teaches_session(host.id)))
    or (missed.id = any (target_session_ids)
      and (private.is_administrator() or private.teaches_session(missed.id)))
  order by profile.display_name;
$$;

