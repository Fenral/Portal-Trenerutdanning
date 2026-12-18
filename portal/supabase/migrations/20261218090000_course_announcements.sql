-- Tavla: beskjeder fra kurslærerne og administrator til ett kurs (Sivert
-- 17.12.2026). Enveis: deltakerne leser, svar går i Meldinger. Ingen
-- reaksjoner, lest-status eller e-post i første versjon.

create table public.course_announcements (
  id uuid primary key default gen_random_uuid(),
  course_run_id uuid not null references public.course_runs(id) on delete cascade,
  author_profile_id uuid not null references public.profiles(id) on delete restrict,
  -- Navnet slik deltakerne ser det. Lagres ved skriving fordi deltakerne
  -- ikke har lesetilgang til andres profiler.
  author_name text not null
    constraint course_announcements_author_name_length
    check (char_length(btrim(author_name)) between 1 and 120),
  title text not null
    constraint course_announcements_title_length
    check (char_length(btrim(title)) between 1 and 120),
  body text not null default ''
    constraint course_announcements_body_length
    check (char_length(body) <= 4000),
  link_url text
    constraint course_announcements_link_https
    check (link_url is null or link_url ~ '^https://[^\s]+$'),
  pinned boolean not null default false,
  -- Siste dag beskjeden vises på Hjem. Den blir liggende på tavla etterpå.
  visible_until date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index course_announcements_course_created_idx
  on public.course_announcements (course_run_id, created_at desc);

-- Én festet beskjed per kurs.
create unique index course_announcements_one_pinned_idx
  on public.course_announcements (course_run_id)
  where pinned;

alter table public.course_announcements enable row level security;

revoke all on table public.course_announcements from anon, authenticated;
grant select, insert, update, delete
  on table public.course_announcements to authenticated;

create policy course_announcements_select
on public.course_announcements
for select
to authenticated
using (
  (select private.is_administrator())
  or private.is_enrolled(course_run_id)
  or private.has_course_role(
    course_run_id,
    array['course_teacher', 'course_lead']::public.portal_role[]
  )
);

create policy course_announcements_insert
on public.course_announcements
for insert
to authenticated
with check (
  author_profile_id = (select private.current_profile_id())
  and (
    (select private.is_administrator())
    or private.has_course_role(
      course_run_id,
      array['course_teacher', 'course_lead']::public.portal_role[]
    )
  )
);

create policy course_announcements_update
on public.course_announcements
for update
to authenticated
using (
  (select private.is_administrator())
  or private.has_course_role(
    course_run_id,
    array['course_teacher', 'course_lead']::public.portal_role[]
  )
)
with check (
  (select private.is_administrator())
  or private.has_course_role(
    course_run_id,
    array['course_teacher', 'course_lead']::public.portal_role[]
  )
);

create policy course_announcements_delete
on public.course_announcements
for delete
to authenticated
using (
  (select private.is_administrator())
  or private.has_course_role(
    course_run_id,
    array['course_teacher', 'course_lead']::public.portal_role[]
  )
);

-- Kurset og forfatteren kan ikke byttes etter at beskjeden er skrevet.
create function private.course_announcements_guard()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.course_run_id <> old.course_run_id
    or new.author_profile_id <> old.author_profile_id
    or new.author_name <> old.author_name
    or new.created_at <> old.created_at
  then
    raise exception using errcode = '42501', message = 'ANNOUNCEMENT_IMMUTABLE';
  end if;
  new.updated_at := now();
  return new;
end;
$$;

create trigger course_announcements_guard
before update on public.course_announcements
for each row execute function private.course_announcements_guard();
