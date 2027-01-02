-- Rette navn og kurssted, og avlyse et helt kurs (Sivert 02.01.2027).

alter table public.course_runs
  drop constraint course_runs_status_allowed,
  add constraint course_runs_status_allowed
    check (status in ('draft', 'active', 'closed', 'cancelled'));

create function public.update_course_run(
  target_course_run_id uuid,
  target_title text,
  target_location_name text,
  target_location_address text default null,
  target_location_lat double precision default null,
  target_location_lng double precision default null
)
-- Om deltakerne fikk beskjed om nytt sted.
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor_profile_id uuid := private.require_session_administrator();
  run public.course_runs%rowtype;
  new_title text := btrim(coalesce(target_title, ''));
  new_place text := nullif(btrim(coalesce(target_location_name, '')), '');
  old_place text;
  today date := (now() at time zone 'Europe/Oslo')::date;
  announce boolean := false;
begin
  select * into run from public.course_runs
  where id = target_course_run_id for update;
  if run.id is null then
    raise exception using errcode = '22023', message = 'COURSE_RUN_NOT_FOUND';
  end if;
  if run.status = 'cancelled' then
    raise exception using errcode = '22023', message = 'COURSE_RUN_CANCELLED';
  end if;
  if char_length(new_title) not between 2 and 120
    or char_length(new_place) not between 2 and 120
    or (new_place is null and exists (
      select 1 from public.course_templates
      where id = run.template_id and code = 'T1'
    ))
  then
    raise exception using errcode = '22023', message = 'COURSE_RUN_INVALID';
  end if;
  old_place := nullif(btrim(run.location_name), '');

  if new_place is distinct from old_place then
    update public.course_runs set
      title = new_title,
      location_name = new_place,
      location_address = target_location_address,
      location_lat = target_location_lat,
      location_lng = target_location_lng
    where id = run.id;
    -- Samlinger på det gamle stedet følger med. Den som er holdt, eller som
    -- går et annet sted, står urørt.
    update public.course_sessions set location_text = new_place
    where course_run_id = run.id
      and starts_at > now()
      and location_text is not distinct from run.location_name;
    announce := new_place is not null and run.ends_on >= today;
  else
    update public.course_runs set title = new_title where id = run.id;
  end if;

  if announce then
    perform private.announce_session_change(
      run.id, actor_profile_id,
      left('Nytt kurssted: ' || new_place, 120),
      'Sted: ' || new_place
        || coalesce(E'\n\nTidligere: ' || old_place, ''),
      run.ends_on, true
    );
  end if;

  insert into public.audit_events (
    actor_profile_id, action, entity_type, entity_id, before_data, after_data
  )
  values (
    actor_profile_id, 'course.updated', 'course_run', run.id::text,
    jsonb_build_object('title', run.title, 'locationName', run.location_name),
    jsonb_build_object('title', new_title, 'locationName', new_place)
  );
  return announce;
end;
$$;

-- Avlyst kurs: deltakerne får e-post og merkes som sluttet, så de ikke står
-- fast på et kurs som ikke går, og kan hentes opp på et annet. Kurset blir
-- stående som avlyst; ingenting slettes.
create function public.cancel_course_run(
  target_course_run_id uuid,
  target_reason text default null
)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor_profile_id uuid := private.require_session_administrator();
  run public.course_runs%rowtype;
  reason text := nullif(left(btrim(coalesce(target_reason, '')), 500), '');
  affected integer;
begin
  select * into run from public.course_runs
  where id = target_course_run_id for update;
  if run.id is null then
    raise exception using errcode = '22023', message = 'COURSE_RUN_NOT_FOUND';
  end if;
  if run.status = 'cancelled' then
    raise exception using errcode = '22023', message = 'COURSE_RUN_CANCELLED';
  end if;
  if run.ends_on < (now() at time zone 'Europe/Oslo')::date then
    raise exception using errcode = '22023', message = 'COURSE_RUN_ENDED';
  end if;

  update public.course_runs set status = 'cancelled' where id = run.id;

  insert into public.outbox_events (event_type, idempotency_key, payload)
  select 'notification.email',
    'course_cancelled:' || enrollment.id::text || ':' || run.id::text,
    jsonb_build_object(
      'template', 'course_cancelled', 'enrollmentId', enrollment.id,
      'info', reason)
  from public.enrollments as enrollment
  where enrollment.course_run_id = run.id and enrollment.status = 'active'
  union all
  select distinct 'notification.email',
    'course_cancelled:' || assignment.profile_id::text || ':' || run.id::text,
    jsonb_build_object(
      'template', 'course_cancelled',
      'recipientProfileId', assignment.profile_id, 'courseRunId', run.id,
      'info', reason)
  from public.role_assignments as assignment
  where assignment.course_run_id = run.id
    and assignment.role in ('course_teacher', 'course_lead')
    and assignment.revoked_at is null
    and assignment.profile_id <> actor_profile_id
  on conflict (idempotency_key) do nothing;

  with ended as (
    update public.enrollments set
      status = 'withdrawn',
      status_changed_at = now(),
      status_reason = 'Kurset er avlyst'
    where course_run_id = run.id and status in ('active', 'invited')
    returning id
  ), logged as (
    insert into public.audit_events (
      actor_profile_id, action, entity_type, entity_id, reason
    )
    select actor_profile_id, 'enrollment.withdrawn', 'enrollment', id::text,
      'Kurset er avlyst'
    from ended
  )
  select count(*) into affected from ended;

  -- Noen fra andre kurs kan ha avtalt å ta igjen en samling her.
  delete from public.session_catch_ups as plan
  using public.course_sessions as host
  where host.id = plan.host_session_id
    and host.course_run_id = run.id and host.starts_at > now()
    and not exists (
      select 1 from public.attendance_records as attendance
      where attendance.enrollment_id = plan.enrollment_id
        and attendance.session_id = plan.session_id
        and attendance.caught_up_session_id = host.id
    );

  insert into public.audit_events (
    actor_profile_id, action, entity_type, entity_id, reason, before_data,
    after_data
  )
  values (
    actor_profile_id, 'course.cancelled', 'course_run', run.id::text, reason,
    jsonb_build_object('status', run.status),
    jsonb_build_object('status', 'cancelled', 'participants', affected)
  );
  return affected;
end;
$$;

-- Et avlyst kurs er ikke et sted å ta igjen en samling.
create or replace function public.list_catch_up_hosts(target_session_id uuid)
returns table (session_id uuid, title text, starts_at timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  with numbered as (
    select session.id, session.course_run_id, session.starts_at,
      run.status,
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
    and host.status <> 'cancelled'
    and host.starts_at > now() - interval '1 year'
    and (private.is_administrator() or private.teaches_session(own.id))
  order by (host.position = own.position) desc, host.starts_at;
$$;

-- Ingen kan komme inn på et avlyst kurs, heller ikke ved «Gjenåpne», import
-- eller flytting.
create function private.block_cancelled_course()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if exists (
    select 1 from public.course_runs
    where id = new.course_run_id and status = 'cancelled'
  ) then
    raise exception using errcode = '22023', message = 'COURSE_RUN_CANCELLED';
  end if;
  return new;
end;
$$;

create trigger enrollments_block_cancelled
before insert or update of status, course_run_id on public.enrollments
for each row when (new.status in ('active', 'invited'))
execute function private.block_cancelled_course();

revoke all on function private.block_cancelled_course()
  from public, anon, authenticated;
revoke all on function public.update_course_run(
  uuid, text, text, text, double precision, double precision
) from public, anon;
grant execute on function public.update_course_run(
  uuid, text, text, text, double precision, double precision
) to authenticated;
revoke all on function public.cancel_course_run(uuid, text) from public, anon;
grant execute on function public.cancel_course_run(uuid, text)
  to authenticated;
