-- Kontaktinfo til kurslærere, undervisere per samling, og beskjed på e-post
-- når noen blir kurslærer på et kurs eller flyttes til et annet (Sivert
-- 02.01.2027).

-- Kurslærerne på kurset med mobil og e-post. Deltakere kan ikke lese
-- profiler, så dette er den eneste veien, og den gir bare kurslærerne på
-- deltakerens eget kurs.
create function public.list_course_teachers(target_course_run_id uuid)
returns table (profile_id uuid, display_name text, email text, phone text)
language sql
stable
security definer
set search_path = ''
as $$
  select distinct profile.id, profile.display_name,
    profile.normalized_email, nullif(btrim(profile.phone), '')
  from public.course_runs as run
  join public.role_assignments as assignment
    on (assignment.course_run_id = run.id
      or assignment.course_template_id = run.template_id)
    and assignment.role in ('course_teacher', 'course_lead')
    and assignment.revoked_at is null
  join public.profiles as profile on profile.id = assignment.profile_id
  where run.id = target_course_run_id
    and profile.normalized_email not like '%@anonymisert.invalid'
    and (
      private.is_administrator()
      or private.is_enrolled(run.id)
      or private.has_course_role(
        run.id, array['course_teacher', 'course_lead']::public.portal_role[]
      )
    )
  order by profile.display_name;
$$;

-- Kurslæreren retter mobilnummeret deltakerne ser.
create function public.set_own_phone(target_phone text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor_profile_id uuid := private.current_profile_id();
  clean text := nullif(btrim(coalesce(target_phone, '')), '');
begin
  if actor_profile_id is null or not exists (
    select 1 from public.role_assignments
    where profile_id = actor_profile_id
      and role in ('course_teacher', 'course_lead')
      and revoked_at is null
  ) then
    raise exception using errcode = '42501', message = 'PHONE_FORBIDDEN';
  end if;
  if clean !~ '^\+?[0-9][0-9 ]{6,18}[0-9]$' then
    raise exception using errcode = '22023', message = 'PHONE_INVALID';
  end if;
  update public.profiles set phone = clean where id = actor_profile_id;
end;
$$;

-- Undervisere har ikke innlogging. De står med navn på samlingen, og med
-- kontaktinfo bare når de har sagt ja til det. Regelen ligger her, så den
-- gjelder uansett hvor raden kommer fra.
create table public.session_lecturers (
  id uuid primary key default gen_random_uuid(),
  course_session_id uuid not null
    references public.course_sessions(id) on delete cascade,
  name text not null
    constraint session_lecturers_name_length
    check (char_length(btrim(name)) between 2 and 120),
  contact_consent boolean not null default false,
  phone text
    constraint session_lecturers_phone_length
    check (char_length(phone) between 5 and 40),
  email text
    constraint session_lecturers_email_format
    check (
      char_length(email) <= 254
      and email ~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$'
    ),
  created_at timestamptz not null default now(),
  constraint session_lecturers_contact_needs_consent check (
    contact_consent or (phone is null and email is null)
  )
);

create index session_lecturers_session_idx
  on public.session_lecturers (course_session_id);

alter table public.session_lecturers enable row level security;
revoke all on table public.session_lecturers from anon, authenticated;
grant select, insert, update, delete
  on table public.session_lecturers to authenticated;

create policy session_lecturers_select
on public.session_lecturers for select to authenticated
using (private.can_read_course_session(course_session_id));

create policy session_lecturers_insert
on public.session_lecturers for insert to authenticated
with check (private.can_manage_course_session(course_session_id));

create policy session_lecturers_update
on public.session_lecturers for update to authenticated
using (private.can_manage_course_session(course_session_id))
with check (private.can_manage_course_session(course_session_id));

create policy session_lecturers_delete
on public.session_lecturers for delete to authenticated
using (private.can_manage_course_session(course_session_id));

-- Ny kurslærer på et kurs får e-post med lenke. Bare når tildelingen gjøres i
-- portalen: data som legges rett i databasen, skal ikke sende noe.
create function private.email_new_course_teacher()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if nullif(current_setting('request.jwt.claims', true), '') is null
    or new.granted_by = new.profile_id
    or exists (
      select 1 from public.role_assignments as other
      where other.profile_id = new.profile_id
        and other.course_run_id = new.course_run_id
        and other.id <> new.id
        and other.role in ('course_teacher', 'course_lead')
        and other.revoked_at is null
    )
    or not exists (
      select 1 from public.course_runs as run
      where run.id = new.course_run_id
        and run.status <> 'cancelled'
        and run.title !~ ' · mal$'
        and run.ends_on >= (now() at time zone 'Europe/Oslo')::date
    )
  then
    return new;
  end if;

  insert into public.outbox_events (event_type, idempotency_key, payload)
  values (
    'notification.email',
    'teacher_assigned:' || new.id::text,
    jsonb_build_object(
      'template', 'teacher_assigned',
      'assignmentId', new.id,
      'recipientProfileId', new.profile_id,
      'courseRunId', new.course_run_id,
      'path', '/teacher?kurs=' || new.course_run_id::text
    )
  )
  on conflict (idempotency_key) do nothing;
  return new;
end;
$$;

create trigger role_assignments_email_teacher
after insert on public.role_assignments
for each row when (
  new.role in ('course_teacher', 'course_lead')
  and new.course_run_id is not null
)
execute function private.email_new_course_teacher();

-- Deltakeren som flyttes til et annet kurs, får e-post med nytt sted, datoer
-- og kurslærer. Den som hentes opp fra et tidligere år, har selv avtalt det
-- med administrator og får ingen automatisk e-post.
create function private.email_moved_participant()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if exists (
    select 1 from public.course_runs
    where id = old.course_run_id
      and ends_on < (now() at time zone 'Europe/Oslo')::date
  ) then
    return new;
  end if;
  perform private.enqueue_participant_email(
    new.id, 'course_moved', new.id::text || ':' || gen_random_uuid()::text,
    jsonb_build_object(
      'courseRunId', new.course_run_id,
      'path', '/student/sessions?kurs=' || new.course_run_id::text
    )
  );
  return new;
end;
$$;

create trigger enrollments_email_moved
after update of course_run_id on public.enrollments
for each row when (
  old.course_run_id <> new.course_run_id
  and old.status = 'active' and new.status = 'active'
)
execute function private.email_moved_participant();

revoke all on function public.list_course_teachers(uuid) from public, anon;
grant execute on function public.list_course_teachers(uuid) to authenticated;
revoke all on function public.set_own_phone(text) from public, anon;
grant execute on function public.set_own_phone(text) to authenticated;
revoke all on function private.email_new_course_teacher()
  from public, anon, authenticated;
revoke all on function private.email_moved_participant()
  from public, anon, authenticated;
