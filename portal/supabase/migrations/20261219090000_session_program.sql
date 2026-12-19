-- Samlingssiden (Sivert 19.12.2026): kurslæreren skriver fritekst om
-- samlingen og legger inn programmet med klokkeslett. Hvert programpunkt kan
-- lenke til en nettside (presentasjonene er stort sett Vercel-lenker) eller
-- til en fil som er lastet opp til samlingen.

create function private.can_read_course_session(target_session_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.course_sessions as session
    where session.id = target_session_id
      and (
        private.is_administrator()
        or private.is_enrolled(session.course_run_id)
        or private.has_course_role(
          session.course_run_id,
          array['course_teacher', 'course_lead']::public.portal_role[]
        )
      )
  )
$$;

create function private.can_manage_course_session(target_session_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.course_sessions as session
    where session.id = target_session_id
      and (
        private.is_administrator()
        or private.has_course_role(
          session.course_run_id,
          array['course_teacher', 'course_lead']::public.portal_role[]
        )
      )
  )
$$;

revoke all on function private.can_read_course_session(uuid) from public, anon, authenticated;
revoke all on function private.can_manage_course_session(uuid) from public, anon, authenticated;
grant execute on function private.can_read_course_session(uuid) to authenticated;
grant execute on function private.can_manage_course_session(uuid) to authenticated;

-- Fritekst: én tekst per samling.
create table public.course_session_notes (
  course_session_id uuid primary key
    references public.course_sessions(id) on delete cascade,
  body text not null default ''
    constraint course_session_notes_body_length
    check (char_length(body) <= 4000),
  updated_by uuid references public.profiles(id) on delete set null,
  updated_at timestamptz not null default now()
);

-- Programmet: tidspunkt i Oslo-tid (dato + klokkeslett, uten tidssone).
create table public.session_program_items (
  id uuid primary key default gen_random_uuid(),
  course_session_id uuid not null
    references public.course_sessions(id) on delete cascade,
  day date not null,
  start_time time not null,
  end_time time,
  title text not null
    constraint session_program_items_title_length
    check (char_length(btrim(title)) between 1 and 120),
  note text
    constraint session_program_items_note_length
    check (note is null or char_length(note) <= 300),
  link_url text
    constraint session_program_items_link_https
    check (link_url is null or link_url ~ '^https://[^\s]+$'),
  resource_item_id uuid references public.resource_items(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint session_program_items_time_order
    check (end_time is null or end_time > start_time)
);

create index session_program_items_session_idx
  on public.session_program_items (course_session_id, day, start_time);

alter table public.course_session_notes enable row level security;
alter table public.session_program_items enable row level security;

revoke all on table public.course_session_notes from anon, authenticated;
revoke all on table public.session_program_items from anon, authenticated;
grant select, insert, update, delete
  on table public.course_session_notes to authenticated;
grant select, insert, update, delete
  on table public.session_program_items to authenticated;

create policy course_session_notes_select
on public.course_session_notes for select to authenticated
using (private.can_read_course_session(course_session_id));

create policy course_session_notes_insert
on public.course_session_notes for insert to authenticated
with check (private.can_manage_course_session(course_session_id));

create policy course_session_notes_update
on public.course_session_notes for update to authenticated
using (private.can_manage_course_session(course_session_id))
with check (private.can_manage_course_session(course_session_id));

create policy course_session_notes_delete
on public.course_session_notes for delete to authenticated
using (private.can_manage_course_session(course_session_id));

create policy session_program_items_select
on public.session_program_items for select to authenticated
using (private.can_read_course_session(course_session_id));

create policy session_program_items_insert
on public.session_program_items for insert to authenticated
with check (private.can_manage_course_session(course_session_id));

create policy session_program_items_update
on public.session_program_items for update to authenticated
using (private.can_manage_course_session(course_session_id))
with check (private.can_manage_course_session(course_session_id));

create policy session_program_items_delete
on public.session_program_items for delete to authenticated
using (private.can_manage_course_session(course_session_id));

-- En fil på et programpunkt må høre til samme samling.
create function private.session_program_items_guard()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.resource_item_id is not null and not exists (
    select 1
    from public.resource_items as item
    where item.id = new.resource_item_id
      and item.course_session_id = new.course_session_id
  ) then
    raise exception 'PROGRAM_RESOURCE_NOT_IN_SESSION'
      using errcode = '23514';
  end if;
  if tg_op = 'UPDATE' and new.course_session_id <> old.course_session_id then
    raise exception 'PROGRAM_SESSION_IMMUTABLE' using errcode = '23514';
  end if;
  new.updated_at := now();
  return new;
end;
$$;

revoke all on function private.session_program_items_guard() from public, anon, authenticated;

create trigger session_program_items_guard
before insert or update on public.session_program_items
for each row execute function private.session_program_items_guard();
