-- Veileder i klubben bekrefter praksisen via lenke, uten innlogging.
--
-- Bestilt av Sivert 2026-12-19. Flyten:
--   * Deltakeren (eller kurslæreren) fører veilederens navn og e-post.
--   * Deltakeren eller kurslæreren lager en lenke til veilederen. Lenken gjelder
--     bare praksisloggen til én påmelding, varer 30 dager og kan trekkes tilbake.
--   * Veilederen åpner lenken, ser loggen (bare lesing) og bekrefter loggen
--     og/eller den observerte økta med en kort kommentar og navnet sitt.
--   * Kurslæreren godkjenner fortsatt hvert krav selv; bekreftelsen vises ved
--     siden av.
--
-- Lenkens kode lagres bare som sha256-hash, som login_links. Tabellene har RLS
-- uten policyer og ingen rettigheter for anon eller authenticated. Innloggede
-- brukere går gjennom security definer-funksjonene under, som sjekker at de er
-- deltakeren selv eller kurslærer/administrator på kurset. Den offentlige
-- veiledersiden går gjennom to funksjoner som bare tjenestenøkkelen kan kalle.

create table public.practice_supervisor_links (
  id uuid primary key default gen_random_uuid(),
  enrollment_id uuid not null references public.enrollments(id) on delete cascade,
  activity_id uuid not null
    references public.practice_definitions(activity_id) on delete cascade,
  token_hash text not null
    constraint practice_supervisor_links_token_hash_format
    check (token_hash ~ '^[0-9a-f]{64}$'),
  supervisor_name text not null
    constraint practice_supervisor_links_name_length
    check (char_length(btrim(supervisor_name)) between 2 and 120),
  supervisor_email text not null
    constraint practice_supervisor_links_email_format
    check (supervisor_email ~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]{2,}$'
           and char_length(supervisor_email) <= 254),
  created_by uuid not null references public.profiles(id) on delete restrict,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  revoked_at timestamptz,
  constraint practice_supervisor_links_token_hash_unique unique (token_hash),
  constraint practice_supervisor_links_expiry_window check (
    expires_at > created_at and expires_at <= created_at + interval '60 days'
  )
);

create index practice_supervisor_links_enrollment_idx
  on public.practice_supervisor_links (enrollment_id, activity_id, created_at desc);

create index practice_supervisor_links_created_by_idx
  on public.practice_supervisor_links (created_by);

create table public.practice_supervisor_confirmations (
  id uuid primary key default gen_random_uuid(),
  link_id uuid not null
    references public.practice_supervisor_links(id) on delete cascade,
  enrollment_id uuid not null references public.enrollments(id) on delete cascade,
  activity_id uuid not null
    references public.practice_definitions(activity_id) on delete cascade,
  -- Navnet veilederen selv skrev da hun bekreftet.
  supervisor_name text not null
    constraint practice_supervisor_confirmations_name_length
    check (char_length(btrim(supervisor_name)) between 2 and 120),
  log_confirmed boolean not null,
  session_observed boolean not null,
  observed_entry_id uuid references public.practice_entries(id) on delete restrict,
  comment text
    constraint practice_supervisor_confirmations_comment_length
    check (comment is null or char_length(comment) <= 2000),
  -- Loggen slik den sto da den ble bekreftet. Økter ført etterpå er ikke
  -- bekreftet, og det skal kurslæreren kunne se.
  confirmed_entry_count integer not null
    constraint practice_supervisor_confirmations_count_valid
    check (confirmed_entry_count >= 0),
  confirmed_minutes integer not null
    constraint practice_supervisor_confirmations_minutes_valid
    check (confirmed_minutes >= 0),
  confirmed_at timestamptz not null default now(),
  constraint practice_supervisor_confirmations_something_confirmed
    check (log_confirmed or session_observed),
  constraint practice_supervisor_confirmations_observed_entry
    check (observed_entry_id is null or session_observed)
);

create index practice_supervisor_confirmations_lookup_idx
  on public.practice_supervisor_confirmations (enrollment_id, activity_id, confirmed_at desc);

create index practice_supervisor_confirmations_link_idx
  on public.practice_supervisor_confirmations (link_id);

create index practice_supervisor_confirmations_entry_idx
  on public.practice_supervisor_confirmations (observed_entry_id);

alter table public.practice_supervisor_links enable row level security;
alter table public.practice_supervisor_links force row level security;
alter table public.practice_supervisor_confirmations enable row level security;
alter table public.practice_supervisor_confirmations force row level security;

revoke all on table public.practice_supervisor_links from public, anon, authenticated;
revoke all on table public.practice_supervisor_confirmations
  from public, anon, authenticated;
grant select, insert, update, delete on table public.practice_supervisor_links
  to service_role;
grant select, insert, update, delete on table public.practice_supervisor_confirmations
  to service_role;

-- Deltakeren selv (aktiv eller fullført påmelding) eller kurslærer, kursleder
-- og administrator på kurset. Returnerer aktørens profil.
create function private.require_practice_owner_or_staff(
  target_enrollment_id uuid,
  target_activity_id uuid
)
returns uuid
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  actor_profile_id uuid := private.current_profile_id();
  enrollment_record public.enrollments%rowtype;
begin
  select enrollment.* into enrollment_record
  from public.enrollments as enrollment
  where enrollment.id = target_enrollment_id;

  if actor_profile_id is null or enrollment_record.id is null then
    raise exception using errcode = '42501', message = 'PRACTICE_SUPERVISOR_FORBIDDEN';
  end if;

  if not (
    (
      enrollment_record.profile_id = actor_profile_id
      and enrollment_record.status in ('active', 'completed')
    )
    or private.is_administrator()
    or private.has_course_role(
      enrollment_record.course_run_id,
      array['course_teacher', 'course_lead']::public.portal_role[]
    )
  ) then
    raise exception using errcode = '42501', message = 'PRACTICE_SUPERVISOR_FORBIDDEN';
  end if;

  -- Praksisaktiviteten må høre til kurset påmeldingen gjelder.
  if not exists (
    select 1
    from public.practice_definitions as definition
    join public.activities as activity on activity.id = definition.activity_id
    join public.learning_paths as learning_path
      on learning_path.id = activity.learning_path_id
    where definition.activity_id = target_activity_id
      and learning_path.course_run_id = enrollment_record.course_run_id
  ) then
    raise exception using errcode = '22023', message = 'PRACTICE_ACTIVITY_INVALID';
  end if;

  return actor_profile_id;
end;
$$;

-- Deltakeren eller kurslæreren fører veilederen i klubben.
create function public.set_practice_supervisor(
  target_enrollment_id uuid,
  target_activity_id uuid,
  target_full_name text,
  target_email text,
  target_club_name text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor_profile_id uuid;
  clean_name text := regexp_replace(btrim(coalesce(target_full_name, '')), '\s+', ' ', 'g');
  clean_email text := lower(btrim(coalesce(target_email, '')));
  clean_club text := nullif(btrim(coalesce(target_club_name, '')), '');
begin
  actor_profile_id := private.require_practice_owner_or_staff(
    target_enrollment_id, target_activity_id
  );

  if char_length(clean_name) not between 2 and 120 then
    raise exception using errcode = '22023', message = 'PRACTICE_SUPERVISOR_NAME_INVALID';
  end if;

  if clean_email !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]{2,}$'
    or char_length(clean_email) > 254 then
    raise exception using errcode = '22023', message = 'PRACTICE_SUPERVISOR_EMAIL_INVALID';
  end if;

  insert into public.practice_supervisors (
    enrollment_id, full_name, club_name, email, updated_at
  )
  values (target_enrollment_id, clean_name, left(clean_club, 120), clean_email, now())
  on conflict (enrollment_id) do update
  set
    full_name = excluded.full_name,
    club_name = coalesce(excluded.club_name, public.practice_supervisors.club_name),
    email = excluded.email,
    -- Rollen klubben oppga gjelder ikke nødvendigvis en ny person.
    role_title = case
      when public.practice_supervisors.full_name = excluded.full_name
        then public.practice_supervisors.role_title
      else null
    end,
    updated_at = now();

  -- Ny veileder: lenker til den forrige skal ikke lenger virke.
  update public.practice_supervisor_links
  set revoked_at = now()
  where enrollment_id = target_enrollment_id
    and revoked_at is null
    and (supervisor_email <> clean_email or supervisor_name <> clean_name);

  -- Ingen navn eller e-post i revisjonssporet: det er tredjeparts-PII.
  insert into public.audit_events (actor_profile_id, action, entity_type, entity_id)
  values (actor_profile_id, 'practice.supervisor_set', 'enrollment', target_enrollment_id::text);
end;
$$;

-- Lager en ny lenke. Koden lages og hashes på serveren; databasen ser bare
-- hashen. Eldre åpne lenker for samme praksis trekkes tilbake.
create function public.create_practice_supervisor_link(
  target_enrollment_id uuid,
  target_activity_id uuid,
  target_token_hash text,
  target_expires_at timestamptz
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor_profile_id uuid;
  supervisor_record public.practice_supervisors%rowtype;
  link_id uuid;
begin
  actor_profile_id := private.require_practice_owner_or_staff(
    target_enrollment_id, target_activity_id
  );

  if target_token_hash is null or target_token_hash !~ '^[0-9a-f]{64}$' then
    raise exception using errcode = '22023', message = 'PRACTICE_SUPERVISOR_TOKEN_INVALID';
  end if;

  if target_expires_at is null
    or target_expires_at <= now()
    or target_expires_at > now() + interval '60 days' then
    raise exception using errcode = '22023', message = 'PRACTICE_SUPERVISOR_EXPIRY_INVALID';
  end if;

  select supervisor.* into supervisor_record
  from public.practice_supervisors as supervisor
  where supervisor.enrollment_id = target_enrollment_id;

  if supervisor_record.enrollment_id is null or supervisor_record.email is null then
    raise exception using errcode = '22023', message = 'PRACTICE_SUPERVISOR_MISSING';
  end if;

  update public.practice_supervisor_links
  set revoked_at = now()
  where enrollment_id = target_enrollment_id
    and activity_id = target_activity_id
    and revoked_at is null;

  insert into public.practice_supervisor_links (
    enrollment_id, activity_id, token_hash, supervisor_name, supervisor_email,
    created_by, expires_at
  )
  values (
    target_enrollment_id, target_activity_id, target_token_hash,
    supervisor_record.full_name, supervisor_record.email,
    actor_profile_id, target_expires_at
  )
  returning id into link_id;

  insert into public.audit_events (
    actor_profile_id, action, entity_type, entity_id, after_data
  )
  values (
    actor_profile_id, 'practice.supervisor_link_created', 'practice_supervisor_link',
    link_id::text,
    jsonb_build_object('enrollmentId', target_enrollment_id, 'expiresAt', target_expires_at)
  );

  return jsonb_build_object(
    'linkId', link_id,
    'supervisorName', supervisor_record.full_name,
    'supervisorEmail', supervisor_record.email,
    'studentName', (
      select profile.display_name
      from public.enrollments as enrollment
      join public.profiles as profile on profile.id = enrollment.profile_id
      where enrollment.id = target_enrollment_id
    ),
    'expiresAt', target_expires_at
  );
end;
$$;

create function public.revoke_practice_supervisor_link(
  target_enrollment_id uuid,
  target_activity_id uuid
)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor_profile_id uuid;
  revoked_count integer;
begin
  actor_profile_id := private.require_practice_owner_or_staff(
    target_enrollment_id, target_activity_id
  );

  update public.practice_supervisor_links
  set revoked_at = now()
  where enrollment_id = target_enrollment_id
    and activity_id = target_activity_id
    and revoked_at is null;
  get diagnostics revoked_count = row_count;

  if revoked_count > 0 then
    insert into public.audit_events (actor_profile_id, action, entity_type, entity_id)
    values (
      actor_profile_id, 'practice.supervisor_link_revoked', 'enrollment',
      target_enrollment_id::text
    );
  end if;

  return revoked_count;
end;
$$;

create function private.practice_supervisor_confirmation_json(
  target_enrollment_id uuid,
  target_activity_id uuid
)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'supervisorName', confirmation.supervisor_name,
    'logConfirmed', confirmation.log_confirmed,
    'sessionObserved', confirmation.session_observed,
    'observedEntryId', confirmation.observed_entry_id,
    'comment', confirmation.comment,
    'confirmedEntryCount', confirmation.confirmed_entry_count,
    'confirmedMinutes', confirmation.confirmed_minutes,
    'confirmedAt', confirmation.confirmed_at
  )
  from public.practice_supervisor_confirmations as confirmation
  where confirmation.enrollment_id = target_enrollment_id
    and confirmation.activity_id = target_activity_id
  order by confirmation.confirmed_at desc, confirmation.id desc
  limit 1
$$;

-- Status for deltakeren og kurslæreren: åpen lenke og siste bekreftelse.
create function public.get_practice_supervisor_status(
  target_enrollment_id uuid,
  target_activity_id uuid
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform private.require_practice_owner_or_staff(target_enrollment_id, target_activity_id);

  return jsonb_build_object(
    'activeLink', (
      select jsonb_build_object(
        'supervisorName', link.supervisor_name,
        'supervisorEmail', link.supervisor_email,
        'createdAt', link.created_at,
        'expiresAt', link.expires_at
      )
      from public.practice_supervisor_links as link
      where link.enrollment_id = target_enrollment_id
        and link.activity_id = target_activity_id
        and link.revoked_at is null
        and link.expires_at > now()
      order by link.created_at desc
      limit 1
    ),
    'confirmation', private.practice_supervisor_confirmation_json(
      target_enrollment_id, target_activity_id
    )
  );
end;
$$;

-- Felles oppslag for den offentlige siden: lenken og om den kan brukes.
create function private.practice_supervisor_link_state(target_token_hash text)
returns table (link_id uuid, state text)
language sql
stable
security definer
set search_path = ''
as $$
  select
    link.id,
    case
      when link.revoked_at is not null then 'revoked'
      when link.expires_at <= now() then 'expired'
      when enrollment.status not in ('active', 'completed') then 'invalid'
      else 'valid'
    end
  from public.practice_supervisor_links as link
  join public.enrollments as enrollment on enrollment.id = link.enrollment_id
  where link.token_hash = target_token_hash
$$;

-- Det veilederen får se: deltakerens navn, klubb, nivå og praksisloggen for
-- denne ene påmeldingen. Ingen e-post, telefon eller annet om deltakeren.
create function public.get_practice_supervisor_view(target_token_hash text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  link_record public.practice_supervisor_links%rowtype;
  link_state text;
begin
  if target_token_hash is null or target_token_hash !~ '^[0-9a-f]{64}$' then
    return jsonb_build_object('state', 'invalid');
  end if;

  select state.state into link_state
  from private.practice_supervisor_link_state(target_token_hash) as state;

  if link_state is null then
    return jsonb_build_object('state', 'invalid');
  end if;

  if link_state <> 'valid' then
    return jsonb_build_object('state', link_state);
  end if;

  select link.* into link_record
  from public.practice_supervisor_links as link
  where link.token_hash = target_token_hash;

  return (
    select jsonb_build_object(
      'state', 'valid',
      'supervisorName', link_record.supervisor_name,
      'expiresAt', link_record.expires_at,
      'studentName', profile.display_name,
      'clubName', profile.club_name,
      'level', template.level,
      'courseTitle', course_run.title,
      'activityTitle', activity.title,
      'requiredMinutes', definition.required_minutes,
      'entries', coalesce((
        select jsonb_agg(
          jsonb_build_object(
            'id', entry.id,
            'occurredOn', entry.occurred_on,
            'minutes', entry.minutes,
            'category', entry.category,
            'theme', entry.description,
            'targetGroup', entry.target_group,
            'requirementTitle', requirement.title
          )
          order by entry.occurred_on desc, entry.created_at desc
        )
        from public.practice_entries as entry
        left join public.practice_requirements as requirement
          on requirement.id = entry.requirement_id
        where entry.enrollment_id = link_record.enrollment_id
          and entry.activity_id = link_record.activity_id
      ), '[]'::jsonb),
      'confirmation', private.practice_supervisor_confirmation_json(
        link_record.enrollment_id, link_record.activity_id
      )
    )
    from public.enrollments as enrollment
    join public.profiles as profile on profile.id = enrollment.profile_id
    join public.course_runs as course_run on course_run.id = enrollment.course_run_id
    join public.course_templates as template on template.id = course_run.template_id
    join public.practice_definitions as definition
      on definition.activity_id = link_record.activity_id
    join public.activities as activity on activity.id = link_record.activity_id
    where enrollment.id = link_record.enrollment_id
  );
end;
$$;

create function public.confirm_practice_as_supervisor(
  target_token_hash text,
  target_supervisor_name text,
  target_log_confirmed boolean,
  target_session_observed boolean,
  target_observed_entry_id uuid,
  target_comment text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  link_record public.practice_supervisor_links%rowtype;
  link_state text;
  clean_name text := regexp_replace(
    btrim(coalesce(target_supervisor_name, '')), '\s+', ' ', 'g'
  );
  clean_comment text := nullif(btrim(coalesce(target_comment, '')), '');
  entry_count integer;
  entry_minutes integer;
  confirmation_id uuid;
begin
  if target_token_hash is null or target_token_hash !~ '^[0-9a-f]{64}$' then
    raise exception using errcode = '42501', message = 'PRACTICE_SUPERVISOR_LINK_INVALID';
  end if;

  select link.* into link_record
  from public.practice_supervisor_links as link
  where link.token_hash = target_token_hash
  for update;

  select state.state into link_state
  from private.practice_supervisor_link_state(target_token_hash) as state;

  if link_record.id is null or link_state is distinct from 'valid' then
    raise exception using errcode = '42501', message = 'PRACTICE_SUPERVISOR_LINK_INVALID';
  end if;

  if char_length(clean_name) not between 2 and 120 then
    raise exception using errcode = '22023', message = 'PRACTICE_SUPERVISOR_NAME_INVALID';
  end if;

  if not coalesce(target_log_confirmed, false)
    and not coalesce(target_session_observed, false) then
    raise exception using errcode = '22023', message = 'PRACTICE_SUPERVISOR_NOTHING_CONFIRMED';
  end if;

  if clean_comment is not null and char_length(clean_comment) > 2000 then
    raise exception using errcode = '22023', message = 'PRACTICE_SUPERVISOR_COMMENT_TOO_LONG';
  end if;

  if target_observed_entry_id is not null then
    if not coalesce(target_session_observed, false) or not exists (
      select 1 from public.practice_entries as entry
      where entry.id = target_observed_entry_id
        and entry.enrollment_id = link_record.enrollment_id
        and entry.activity_id = link_record.activity_id
    ) then
      raise exception using errcode = '22023', message = 'PRACTICE_SUPERVISOR_ENTRY_INVALID';
    end if;
  end if;

  select count(*)::integer, coalesce(sum(entry.minutes), 0)::integer
  into entry_count, entry_minutes
  from public.practice_entries as entry
  where entry.enrollment_id = link_record.enrollment_id
    and entry.activity_id = link_record.activity_id;

  insert into public.practice_supervisor_confirmations (
    link_id, enrollment_id, activity_id, supervisor_name, log_confirmed,
    session_observed, observed_entry_id, comment, confirmed_entry_count,
    confirmed_minutes
  )
  values (
    link_record.id, link_record.enrollment_id, link_record.activity_id,
    clean_name, coalesce(target_log_confirmed, false),
    coalesce(target_session_observed, false), target_observed_entry_id,
    clean_comment, entry_count, entry_minutes
  )
  returning id into confirmation_id;

  insert into public.audit_events (
    actor_profile_id, action, entity_type, entity_id, after_data
  )
  values (
    null, 'practice.supervisor_confirmed', 'practice_supervisor_confirmation',
    confirmation_id::text,
    jsonb_build_object(
      'enrollmentId', link_record.enrollment_id,
      'linkId', link_record.id,
      'logConfirmed', coalesce(target_log_confirmed, false),
      'sessionObserved', coalesce(target_session_observed, false),
      'entryCount', entry_count
    )
  );

  return jsonb_build_object('confirmationId', confirmation_id);
end;
$$;

-- Veileder er tredjeparts-PII. Når en deltaker anonymiseres (profilen får en
-- @anonymisert.invalid-adresse), slettes veileder, lenker og bekreftelser for
-- påmeldingene hennes, slik attestantene slettes.
create function private.scrub_practice_supervisors_on_anonymize()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.normalized_email like '%@anonymisert.invalid'
    and old.normalized_email is distinct from new.normalized_email then
    delete from public.practice_supervisor_confirmations
    where enrollment_id in (
      select enrollment.id from public.enrollments as enrollment
      where enrollment.profile_id = new.id
    );
    delete from public.practice_supervisor_links
    where enrollment_id in (
      select enrollment.id from public.enrollments as enrollment
      where enrollment.profile_id = new.id
    );
    delete from public.practice_supervisors
    where enrollment_id in (
      select enrollment.id from public.enrollments as enrollment
      where enrollment.profile_id = new.id
    );
  end if;
  return new;
end;
$$;

create trigger profiles_scrub_practice_supervisors
after update of normalized_email on public.profiles
for each row execute function private.scrub_practice_supervisors_on_anonymize();

revoke all on function private.require_practice_owner_or_staff(uuid, uuid)
  from public, anon, authenticated;
revoke all on function private.practice_supervisor_confirmation_json(uuid, uuid)
  from public, anon, authenticated;
revoke all on function private.practice_supervisor_link_state(text)
  from public, anon, authenticated;
revoke all on function private.scrub_practice_supervisors_on_anonymize()
  from public, anon, authenticated;

revoke all on function public.set_practice_supervisor(uuid, uuid, text, text, text)
  from public, anon;
revoke all on function public.create_practice_supervisor_link(uuid, uuid, text, timestamptz)
  from public, anon;
revoke all on function public.revoke_practice_supervisor_link(uuid, uuid)
  from public, anon;
revoke all on function public.get_practice_supervisor_status(uuid, uuid)
  from public, anon;
grant execute on function public.set_practice_supervisor(uuid, uuid, text, text, text)
  to authenticated;
grant execute on function public.create_practice_supervisor_link(uuid, uuid, text, timestamptz)
  to authenticated;
grant execute on function public.revoke_practice_supervisor_link(uuid, uuid)
  to authenticated;
grant execute on function public.get_practice_supervisor_status(uuid, uuid)
  to authenticated;

-- Den offentlige siden: bare serveren, med tjenestenøkkelen.
revoke all on function public.get_practice_supervisor_view(text)
  from public, anon, authenticated;
revoke all on function public.confirm_practice_as_supervisor(
  text, text, boolean, boolean, uuid, text
) from public, anon, authenticated;
grant execute on function public.get_practice_supervisor_view(text) to service_role;
grant execute on function public.confirm_practice_as_supervisor(
  text, text, boolean, boolean, uuid, text
) to service_role;
