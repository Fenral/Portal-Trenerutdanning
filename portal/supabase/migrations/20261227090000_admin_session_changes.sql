-- Endre, legge til og avlyse samlinger etter at kurset er opprettet.
-- Besluttet av Sivert 27.12.2026: bare utdanningsansvarlig kan gjøre det, og
-- deltakerne får beskjed på tavla. Endringen, tavlebeskjeden og
-- revisjonssporet lagres i samme transaksjon.

create function private.require_session_administrator()
returns uuid
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  actor_profile_id uuid := private.current_profile_id();
begin
  if actor_profile_id is null or not private.is_administrator() then
    raise exception using
      errcode = '42501', message = 'COURSE_SESSION_CHANGE_FORBIDDEN';
  end if;
  return actor_profile_id;
end;
$$;

-- Samlingene nummereres etter dato i hele portalen, så sort_order må følge
-- datoene. To steg fordi (course_run_id, sort_order) er unik per rad.
create function private.resequence_course_sessions(target_course_run_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.course_sessions
  set sort_order = sort_order + 10000
  where course_run_id = target_course_run_id;

  update public.course_sessions as session
  set sort_order = ordered.position::smallint
  from (
    select id, row_number() over (order by starts_at, sort_order, id) as position
    from public.course_sessions
    where course_run_id = target_course_run_id
  ) as ordered
  where session.id = ordered.id;
end;
$$;

create function private.announce_session_change(
  target_course_run_id uuid,
  actor_profile_id uuid,
  announcement_title text,
  announcement_body text,
  announcement_visible_until date,
  -- Ny tid, nytt sted og avlysning sendes også på e-post. Nye samlinger gjør ikke.
  send_email boolean
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  announcement_id uuid;
begin
  if nullif(btrim(announcement_title), '') is null then return; end if;
  insert into public.course_announcements (
    course_run_id, author_profile_id, author_name, title, body, visible_until
  )
  values (
    target_course_run_id, actor_profile_id, 'Trenerutdanningen',
    left(btrim(announcement_title), 120), coalesce(announcement_body, ''),
    announcement_visible_until
  )
  returning id into announcement_id;

  if not send_email then return; end if;
  insert into public.outbox_events (event_type, idempotency_key, payload)
  select 'notification.email',
    'session_change:' || announcement_id::text || ':' || enrollment.id::text,
    jsonb_build_object(
      'template', 'session_change',
      'enrollmentId', enrollment.id,
      'detail', left(btrim(announcement_title), 120),
      'path', '/student/tavle?kurs=' || target_course_run_id::text
        || '#' || announcement_id::text
    )
  from public.enrollments as enrollment
  where enrollment.course_run_id = target_course_run_id
    and enrollment.status = 'active';
end;
$$;

-- target_session_id null = ny samling.
create function public.save_course_session(
  target_course_run_id uuid,
  target_session_id uuid,
  target_title text,
  target_starts_at timestamptz,
  target_ends_at timestamptz,
  target_location text,
  target_session_type text,
  target_is_required boolean,
  announcement_title text default null,
  announcement_body text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor_profile_id uuid := private.require_session_administrator();
  before_record public.course_sessions%rowtype;
  after_record public.course_sessions%rowtype;
  session_count integer;
begin
  perform 1 from public.course_runs
  where id = target_course_run_id for update;
  if not found then
    raise exception using errcode = '22023', message = 'COURSE_RUN_NOT_FOUND';
  end if;

  if char_length(btrim(coalesce(target_title, ''))) not between 2 and 120
    or target_starts_at is null
    or target_ends_at is null
    or target_ends_at <= target_starts_at
    or target_session_type is null
    or target_session_type not in ('regular', 'youth_drive')
    or target_is_required is null
  then
    raise exception using errcode = '22023', message = 'COURSE_SESSION_INVALID';
  end if;

  if target_session_id is null then
    select count(*) into session_count
    from public.course_sessions where course_run_id = target_course_run_id;
    if session_count >= 24 then
      raise exception using
        errcode = '22023', message = 'COURSE_SESSION_LIMIT_REACHED';
    end if;

    insert into public.course_sessions (
      course_run_id, title, starts_at, ends_at, location_text, sort_order,
      session_type, is_required
    )
    select
      target_course_run_id, btrim(target_title), target_starts_at,
      target_ends_at, nullif(btrim(target_location), ''),
      coalesce(max(sort_order), 0) + 1, target_session_type, target_is_required
    from public.course_sessions
    where course_run_id = target_course_run_id
    returning * into after_record;
  else
    select * into before_record
    from public.course_sessions
    where id = target_session_id and course_run_id = target_course_run_id
    for update;
    if before_record.id is null then
      raise exception using
        errcode = '22023', message = 'COURSE_SESSION_NOT_FOUND';
    end if;

    update public.course_sessions
    set
      title = btrim(target_title),
      starts_at = target_starts_at,
      ends_at = target_ends_at,
      location_text = nullif(btrim(target_location), ''),
      session_type = target_session_type,
      is_required = target_is_required
    where id = target_session_id
    returning * into after_record;
  end if;

  perform private.resequence_course_sessions(target_course_run_id);

  -- Kursperioden må romme samlingene; ellers regnes kurset som avsluttet før
  -- siste samling. Den krympes aldri.
  update public.course_runs
  set
    starts_on = least(
      starts_on, (target_starts_at at time zone 'Europe/Oslo')::date),
    ends_on = greatest(
      ends_on, (target_ends_at at time zone 'Europe/Oslo')::date)
  where id = target_course_run_id;

  perform private.announce_session_change(
    target_course_run_id, actor_profile_id, announcement_title,
    announcement_body, (target_ends_at at time zone 'Europe/Oslo')::date,
    target_session_id is not null
  );

  insert into public.audit_events (
    actor_profile_id, action, entity_type, entity_id, before_data, after_data
  )
  values (
    actor_profile_id,
    case when target_session_id is null
      then 'course_session.added' else 'course_session.updated' end,
    'course_session', after_record.id::text,
    case when target_session_id is null then null else to_jsonb(before_record) end,
    to_jsonb(after_record)
  );

  return after_record.id;
end;
$$;

create function public.cancel_course_session(
  target_session_id uuid,
  target_reason text default null,
  announcement_title text default null,
  announcement_body text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor_profile_id uuid := private.require_session_administrator();
  session_record public.course_sessions%rowtype;
  removed_attendance jsonb;
  enrollment_id uuid;
begin
  select * into session_record
  from public.course_sessions where id = target_session_id;
  if session_record.id is null then
    raise exception using
      errcode = '22023', message = 'COURSE_SESSION_NOT_FOUND';
  end if;
  perform 1 from public.course_runs
  where id = session_record.course_run_id for update;

  if session_record.starts_at <= now() then
    raise exception using
      errcode = '22023', message = 'COURSE_SESSION_ALREADY_STARTED';
  end if;

  -- Oppmøtekravet kan ikke oppfylles på et kurs uten obligatoriske samlinger.
  if session_record.is_required and session_record.session_type = 'regular'
    and not exists (
      select 1 from public.course_sessions
      where course_run_id = session_record.course_run_id
        and id <> target_session_id
        and is_required and session_type = 'regular'
    )
  then
    raise exception using errcode = '22023', message = 'COURSE_SESSION_LAST';
  end if;

  -- Oppmøte kan være ført på forhånd for dem som tok samlingen et annet sted.
  -- Kravet faller bort med samlingen; føringene bevares i revisjonssporet.
  with removed as (
    delete from public.attendance_records
    where session_id = target_session_id
    returning *
  )
  select coalesce(jsonb_agg(to_jsonb(removed)), '[]'::jsonb)
  into removed_attendance from removed;
  delete from public.course_session_selections
  where session_id = target_session_id;
  delete from public.course_sessions where id = target_session_id;

  perform private.resequence_course_sessions(session_record.course_run_id);
  perform private.announce_session_change(
    session_record.course_run_id, actor_profile_id, announcement_title,
    announcement_body,
    (session_record.ends_at at time zone 'Europe/Oslo')::date,
    true
  );

  insert into public.audit_events (
    actor_profile_id, action, entity_type, entity_id, reason, before_data
  )
  values (
    actor_profile_id, 'course_session.cancelled', 'course_session',
    target_session_id::text, nullif(btrim(target_reason), ''),
    to_jsonb(session_record)
      || jsonb_build_object('attendance', removed_attendance)
  );

  -- Med ett krav mindre kan noen ha oppfylt alt.
  for enrollment_id in
    select id from public.enrollments
    where course_run_id = session_record.course_run_id and status = 'active'
  loop
    perform private.try_complete_enrollment(enrollment_id);
  end loop;
end;
$$;

revoke all on function private.require_session_administrator()
  from public, anon, authenticated;
revoke all on function private.resequence_course_sessions(uuid)
  from public, anon, authenticated;
revoke all on function private.announce_session_change(uuid, uuid, text, text, date, boolean)
  from public, anon, authenticated;
revoke all on function public.save_course_session(
  uuid, uuid, text, timestamptz, timestamptz, text, text, boolean, text, text
) from public, anon;
grant execute on function public.save_course_session(
  uuid, uuid, text, timestamptz, timestamptz, text, text, boolean, text, text
) to authenticated;
revoke all on function public.cancel_course_session(uuid, text, text, text)
  from public, anon;
grant execute on function public.cancel_course_session(uuid, text, text, text)
  to authenticated;
