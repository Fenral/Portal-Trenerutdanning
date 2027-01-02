-- Presentasjonslenke per samling, og innholdet på samlingene med når et kurs
-- dupliseres (Sivert 02.01.2027).

-- Ingen rad = standardlenken for nivået vises, som før. Tom url = standard-
-- lenken, men med egen synlighet.
create table public.course_session_presentations (
  course_session_id uuid primary key
    references public.course_sessions(id) on delete cascade,
  url text
    constraint course_session_presentations_https
    check (char_length(url) <= 500 and url ~ '^https://[^\s]+$'),
  is_visible boolean not null default true,
  updated_at timestamptz not null default now()
);

alter table public.course_session_presentations enable row level security;
revoke all on table public.course_session_presentations
  from anon, authenticated;
grant select, insert, update
  on table public.course_session_presentations to authenticated;

create policy course_session_presentations_manage
on public.course_session_presentations for all to authenticated
using (private.can_manage_course_session(course_session_id))
with check (private.can_manage_course_session(course_session_id));

-- Deltakeren leser gjennom funksjonen: den sier at presentasjonen er skjult,
-- men gir ikke lenken før den vises.
create function public.get_session_presentation(target_session_id uuid)
returns table (url text, is_visible boolean)
language sql
stable
security definer
set search_path = ''
as $$
  select
    case
      when presentation.is_visible
        or private.can_manage_course_session(target_session_id)
      then presentation.url
    end,
    presentation.is_visible
  from public.course_session_presentations as presentation
  where presentation.course_session_id = target_session_id
    and private.can_read_course_session(target_session_id);
$$;

revoke all on function public.get_session_presentation(uuid) from public, anon;
grant execute on function public.get_session_presentation(uuid)
  to authenticated;

-- Program, tekst og presentasjonslenke fra samlingene kurset er duplisert
-- fra. Programpunktene flyttes like mange dager som samlingen. Er den nye
-- samlingen kortere, havner resten på siste dag. Filer hører til den gamle
-- samlingen og følger ikke med.
create function public.copy_session_material(target_pairs jsonb)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor_profile_id uuid := private.require_session_administrator();
  source_session public.course_sessions%rowtype;
  new_session public.course_sessions%rowtype;
  first_day date;
  last_day date;
  pair record;
  copied integer := 0;
begin
  if jsonb_typeof(target_pairs) is distinct from 'array'
    or jsonb_array_length(target_pairs) > 24 then
    raise exception using errcode = '22023', message = 'SESSION_COPY_INVALID';
  end if;

  for pair in
    select * from jsonb_to_recordset(target_pairs)
      as item(source uuid, target uuid)
  loop
    select * into source_session
    from public.course_sessions where id = pair.source;
    select * into new_session
    from public.course_sessions where id = pair.target for update;
    -- Kan være avlyst mens skjemaet sto åpent.
    continue when source_session.id is null or new_session.id is null
      or source_session.id = new_session.id;
    -- Et nytt forsøk skal ikke gi dobbelt program.
    continue when exists (
      select 1 from public.session_program_items
      where course_session_id = new_session.id
    );
    first_day := (new_session.starts_at at time zone 'Europe/Oslo')::date;
    last_day := (new_session.ends_at at time zone 'Europe/Oslo')::date;

    insert into public.session_program_items (
      course_session_id, day, start_time, end_time, title, note, link_url
    )
    select new_session.id,
      greatest(first_day, least(last_day, first_day + (
        item.day - (source_session.starts_at at time zone 'Europe/Oslo')::date
      ))),
      item.start_time, item.end_time, item.title, item.note, item.link_url
    from public.session_program_items as item
    where item.course_session_id = source_session.id;

    insert into public.course_session_notes (
      course_session_id, body, updated_by
    )
    select new_session.id, note.body, actor_profile_id
    from public.course_session_notes as note
    where note.course_session_id = source_session.id and note.body <> ''
    on conflict (course_session_id) do nothing;

    insert into public.course_session_presentations (course_session_id, url)
    select new_session.id, presentation.url
    from public.course_session_presentations as presentation
    where presentation.course_session_id = source_session.id
      and presentation.url is not null
    on conflict (course_session_id) do nothing;
    copied := copied + 1;
  end loop;
  return copied;
end;
$$;

revoke all on function public.copy_session_material(jsonb) from public, anon;
grant execute on function public.copy_session_material(jsonb)
  to authenticated;
