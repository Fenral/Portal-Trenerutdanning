-- Samling tatt igjen på et annet kurs: synlig og førbar på begge kursene.
-- Besluttet av Sivert 27.12.2026: deltakeren står i oppmøtelista både på sitt
-- eget kurs og på kurset der samlingen tas igjen, og begge kurslærerne kan
-- føre. Avløser regelen i 20261227130000 om at bare den ene kunne.

create table public.session_catch_ups (
  enrollment_id uuid not null
    references public.enrollments(id) on delete cascade,
  -- Samlingen på eget kurs som tas igjen.
  session_id uuid not null
    references public.course_sessions(id) on delete cascade,
  -- Samlingen på det andre kurset. Avlyses den, faller avtalen bort.
  host_session_id uuid not null
    references public.course_sessions(id) on delete cascade,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  primary key (enrollment_id, session_id),
  unique (enrollment_id, host_session_id),
  check (session_id <> host_session_id)
);
create index session_catch_ups_session_idx
  on public.session_catch_ups (session_id);
create index session_catch_ups_host_idx
  on public.session_catch_ups (host_session_id);

-- Leses og endres bare gjennom funksjonene under.
alter table public.session_catch_ups enable row level security;
revoke all on public.session_catch_ups from public, anon, authenticated;

insert into public.session_catch_ups (
  enrollment_id, session_id, host_session_id, created_by
)
select enrollment_id, session_id, caught_up_session_id, recorded_by
from public.attendance_records
where caught_up_session_id is not null;

-- Deltakeren kan også ha vært borte noen timer, eller ikke ha møtt.
alter table public.attendance_records
  drop constraint attendance_records_caught_up_valid,
  add constraint attendance_records_caught_up_valid check (
    (caught_up_session_id is null) = (caught_up_at is null)
  );

create function private.teaches_session(target_session_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.course_sessions as session
    where session.id = target_session_id
      and private.has_course_role(
        session.course_run_id,
        array['course_teacher', 'course_lead']::public.portal_role[]
      )
  );
$$;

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
  plan public.session_catch_ups%rowtype;
  host_title text;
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

  select * into plan from public.session_catch_ups
  where enrollment_id = target_enrollment_id
    and session_id = target_session_id;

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
      -- Kurslæreren der samlingen tas igjen, fører på lik linje.
      or private.teaches_session(plan.host_session_id)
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

  select run.title || ' · ' || host.title into host_title
  from public.course_sessions as host
  join public.course_runs as run on run.id = host.course_run_id
  where host.id = plan.host_session_id;

  insert into public.attendance_records (
    enrollment_id,
    course_run_id,
    session_id,
    planned_minutes,
    present_minutes,
    reason,
    absence_note,
    caught_up_session_id,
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
    plan.host_session_id,
    host_title,
    actor_profile_id
  )
  on conflict (enrollment_id, session_id) do update
  set
    planned_minutes = excluded.planned_minutes,
    present_minutes = excluded.present_minutes,
    reason = excluded.reason,
    absence_note = excluded.absence_note,
    caught_up_session_id = excluded.caught_up_session_id,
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
      'caughtUpSessionId', plan.host_session_id
    )
  );

  return private.try_complete_enrollment(target_enrollment_id);
end;
$$;

-- Avtalen: én deltaker, samlingen som mangler og samlingen der den tas igjen.
-- Kurslæreren på hvilket som helst av de to kursene kan legge den inn.
create function public.plan_catch_up(
  target_host_session_id uuid,
  target_enrollment_id uuid,
  target_session_id uuid
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor_profile_id uuid := private.current_profile_id();
begin
  if actor_profile_id is null
    or not (
      private.is_administrator()
      or private.teaches_session(target_host_session_id)
      or private.teaches_session(target_session_id)
    )
  then
    raise exception using errcode = '42501', message = 'CATCH_UP_FORBIDDEN';
  end if;

  if not exists (
    select 1
    from public.enrollments as enrollment
    join public.course_sessions as missed
      on missed.course_run_id = enrollment.course_run_id
    join public.course_runs as own_run on own_run.id = missed.course_run_id
    join public.course_sessions as host on host.id = target_host_session_id
    join public.course_runs as host_run on host_run.id = host.course_run_id
    where enrollment.id = target_enrollment_id
      and enrollment.status = 'active'
      and missed.id = target_session_id
      and host.course_run_id <> missed.course_run_id
      and host_run.template_id = own_run.template_id
      and missed.is_required and missed.session_type = 'regular'
      and host.is_required and host.session_type = 'regular'
  ) then
    raise exception using errcode = '22023', message = 'CATCH_UP_INVALID';
  end if;

  if exists (
    select 1 from public.session_catch_ups
    where enrollment_id = target_enrollment_id
      and (
        session_id = target_session_id
        or host_session_id = target_host_session_id
      )
  ) or exists (
    select 1 from public.attendance_records
    where enrollment_id = target_enrollment_id
      and session_id = target_session_id
      and present_minutes = planned_minutes
  ) then
    raise exception using
      errcode = '22023', message = 'CATCH_UP_ALREADY_RECORDED';
  end if;

  insert into public.session_catch_ups (
    enrollment_id, session_id, host_session_id, created_by
  )
  values (
    target_enrollment_id, target_session_id, target_host_session_id,
    actor_profile_id
  );

  insert into public.audit_events (
    actor_profile_id, action, entity_type, entity_id, after_data
  )
  values (
    actor_profile_id, 'attendance.catch_up_planned', 'enrollment',
    target_enrollment_id::text,
    jsonb_build_object(
      'sessionId', target_session_id,
      'caughtUpSessionId', target_host_session_id
    )
  );
end;
$$;

-- Melder på og fører til stede i ett. Beholdt for forrige versjon av portalen.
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
  own_minutes integer;
  planned integer;
begin
  perform private.catch_up_host_session(target_host_session_id);
  perform public.plan_catch_up(
    target_host_session_id, target_enrollment_id, target_session_id
  );

  select * into missed from public.course_sessions
  where id = target_session_id;
  own_minutes :=
    extract(epoch from missed.ends_at - missed.starts_at)::integer / 60;
  planned := coalesce(
    (
      select planned_minutes from public.attendance_records
      where enrollment_id = target_enrollment_id
        and session_id = target_session_id
    ),
    -- Samme regel som defaultPlannedMinutes i portalen.
    case when own_minutes <= 240
      then greatest(1, round(own_minutes / 60.0)::integer) * 60
      else 420
    end
  );
  return public.record_attendance(
    target_enrollment_id, target_session_id, planned, planned,
    'Tatt igjen på et annet kurs'
  );
end;
$$;

create or replace function public.remove_catch_up(
  target_host_session_id uuid,
  target_enrollment_id uuid
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  plan public.session_catch_ups%rowtype;
  removed public.attendance_records%rowtype;
begin
  select * into plan from public.session_catch_ups
  where enrollment_id = target_enrollment_id
    and host_session_id = target_host_session_id;

  if private.current_profile_id() is null
    or not (
      private.is_administrator()
      or private.teaches_session(target_host_session_id)
      or private.teaches_session(plan.session_id)
    )
  then
    raise exception using errcode = '42501', message = 'CATCH_UP_FORBIDDEN';
  end if;

  -- Er kurset fullført på grunnlag av føringen, må admin se på det.
  if plan.enrollment_id is null
    or not exists (
      select 1 from public.enrollments
      where id = target_enrollment_id and status = 'active'
    )
  then
    raise exception using errcode = '22023', message = 'CATCH_UP_NOT_REMOVABLE';
  end if;

  delete from public.session_catch_ups
  where enrollment_id = plan.enrollment_id and session_id = plan.session_id;

  -- Fravær ført før avtalen, blir stående.
  delete from public.attendance_records
  where enrollment_id = plan.enrollment_id
    and session_id = plan.session_id
    and caught_up_session_id = plan.host_session_id
  returning * into removed;

  insert into public.audit_events (
    actor_profile_id, action, entity_type, entity_id, before_data
  )
  values (
    private.current_profile_id(), 'attendance.catch_up_removed',
    'enrollment', target_enrollment_id::text,
    jsonb_build_object(
      'sessionId', plan.session_id,
      'caughtUpSessionId', plan.host_session_id,
      'attendance', to_jsonb(removed)
    )
  );
end;
$$;

-- Avtalene for samlingene som spørres etter, sett fra begge kursene.
-- `is_host` er sann når samlingen er der deltakeren tar den igjen.
drop function public.list_session_catch_ups(uuid[]);
create function public.list_session_catch_ups(target_session_ids uuid[])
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
    attendance.planned_minutes, attendance.present_minutes,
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

-- Samlinger på andre kurs på samme nivå der denne samlingen kan tas igjen.
-- Samme samlingsnummer først. Kurs som er slutt for over ett år siden, er ute.
create function public.list_catch_up_hosts(target_session_id uuid)
returns table (session_id uuid, title text, starts_at timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  with numbered as (
    select session.id, session.course_run_id, session.starts_at,
      run.title || ' · ' || session.title as title,
      row_number() over (
        partition by session.course_run_id
        order by session.starts_at, session.sort_order
      ) as position
    from public.course_sessions as session
    join public.course_runs as run on run.id = session.course_run_id
    where session.is_required and session.session_type = 'regular'
      and run.template_id = (
        select own_run.template_id
        from public.course_sessions as own
        join public.course_runs as own_run on own_run.id = own.course_run_id
        where own.id = target_session_id
      )
  )
  select host.id, host.title, host.starts_at
  from numbered as own
  join numbered as host on host.course_run_id <> own.course_run_id
  where own.id = target_session_id
    and host.starts_at > now() - interval '1 year'
    and (private.is_administrator() or private.teaches_session(own.id))
  order by (host.position = own.position) desc, host.starts_at;
$$;

-- Flyttes deltakeren, følger avtalen med til samme samling på det nye kurset.
-- Går den dit samlingen skulle tas igjen, er det vanlig oppmøte der.
create function private.move_catch_ups()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  with numbered as (
    select id, course_run_id,
      row_number() over (
        partition by course_run_id order by starts_at, sort_order, id
      ) as position
    from public.course_sessions
    where course_run_id in (old.course_run_id, new.course_run_id)
      and is_required and session_type = 'regular'
  )
  update public.session_catch_ups as plan
  set session_id = target.id
  from numbered as source
  join numbered as target
    on target.course_run_id = new.course_run_id
    and target.position = source.position
  where plan.enrollment_id = new.id
    and source.id = plan.session_id
    and source.course_run_id = old.course_run_id
    and not exists (
      select 1 from public.course_sessions
      where id = plan.host_session_id and course_run_id = new.course_run_id
    );

  delete from public.session_catch_ups as plan
  using public.course_sessions as session
  where plan.enrollment_id = new.id
    and session.id = plan.session_id
    and session.course_run_id <> new.course_run_id;
  return null;
end;
$$;

create trigger enrollments_move_catch_ups
after update of course_run_id on public.enrollments
for each row when (old.course_run_id is distinct from new.course_run_id)
execute function private.move_catch_ups();

revoke all on function private.teaches_session(uuid) from public, anon, authenticated;
revoke all on function private.move_catch_ups() from public, anon, authenticated;
revoke all on function public.plan_catch_up(uuid, uuid, uuid) from public, anon;
revoke all on function public.list_session_catch_ups(uuid[]) from public, anon;
revoke all on function public.list_catch_up_hosts(uuid) from public, anon;
grant execute on function public.plan_catch_up(uuid, uuid, uuid) to authenticated;
grant execute on function public.list_session_catch_ups(uuid[]) to authenticated;
grant execute on function public.list_catch_up_hosts(uuid) to authenticated;
