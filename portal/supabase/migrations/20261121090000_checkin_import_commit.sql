-- ADM-02: gjennomføring av en Checkin-import.
--
-- Forhåndsvisningen er ren lesing; denne funksjonen er det ene stedet som
-- skriver. Den er bevisst idempotent: den sammenligner mot det som allerede
-- finnes, så samme fil kjørt to ganger gir null endringer andre gang. Det er
-- ikke en optimalisering — en administrator som er usikker på om importen gikk
-- gjennom, skal trygt kunne kjøre den om igjen.

create or replace function public.commit_checkin_import(
  target_course_run_id uuid,
  rows jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor_profile_id uuid;
  entry jsonb;
  existing_profile public.profiles%rowtype;
  matched_profile uuid;
  created integer := 0;
  updated integer := 0;
  enrolled integer := 0;
  skipped integer := 0;
begin
  actor_profile_id := private.current_profile_id();

  if actor_profile_id is null or not private.is_administrator() then
    raise exception using errcode = '42501', message = 'IMPORT_FORBIDDEN';
  end if;

  if not exists (
    select 1 from public.course_runs where id = target_course_run_id
  ) then
    raise exception using
      errcode = '22023', message = 'IMPORT_COURSE_NOT_FOUND';
  end if;

  if jsonb_typeof(rows) <> 'array' then
    raise exception using errcode = '22023', message = 'IMPORT_ROWS_INVALID';
  end if;

  if jsonb_array_length(rows) > 5000 then
    raise exception using errcode = '22023', message = 'IMPORT_TOO_MANY_ROWS';
  end if;

  for entry in select * from jsonb_array_elements(rows)
  loop
    -- Bare rader forhåndsvisningen merket som handling slipper gjennom.
    -- «uendret», «mulig duplikat» og «avvist» skal aldri skrives.
    if coalesce(entry ->> 'status', '') not in ('ny', 'oppdater') then
      skipped := skipped + 1;
      continue;
    end if;

    if coalesce(btrim(entry ->> 'email'), '') = ''
      or coalesce(btrim(entry ->> 'displayName'), '') = '' then
      skipped := skipped + 1;
      continue;
    end if;

    select * into existing_profile
    from public.profiles
    where normalized_email = lower(btrim(entry ->> 'email'));

    if found then
      matched_profile := existing_profile.id;

      update public.profiles
      set
        display_name = btrim(entry ->> 'displayName'),
        club_name = nullif(btrim(coalesce(entry ->> 'clubName', '')), ''),
        birth_year = coalesce(
          (entry ->> 'birthYear')::int, existing_profile.birth_year
        ),
        updated_at = now()
      where id = matched_profile
        and (
          display_name is distinct from btrim(entry ->> 'displayName')
          or club_name is distinct from
             nullif(btrim(coalesce(entry ->> 'clubName', '')), '')
          or birth_year is distinct from coalesce(
               (entry ->> 'birthYear')::int, existing_profile.birth_year
             )
        );

      if found then
        updated := updated + 1;
      end if;
    else
      insert into public.profiles
        (display_name, normalized_email, club_name, birth_year)
      values (
        btrim(entry ->> 'displayName'),
        lower(btrim(entry ->> 'email')),
        nullif(btrim(coalesce(entry ->> 'clubName', '')), ''),
        (entry ->> 'birthYear')::int
      )
      returning id into matched_profile;

      created := created + 1;
    end if;

    -- Påmeldingen er det som gjør deltakeren synlig på kurset.
    if not exists (
      select 1 from public.enrollments as existing_enrollment
      where existing_enrollment.course_run_id = target_course_run_id
        and existing_enrollment.profile_id = matched_profile
    ) then
      insert into public.enrollments
        (course_run_id, profile_id, status, status_changed_at)
      values (target_course_run_id, matched_profile, 'active', now());

      enrolled := enrolled + 1;
    end if;
  end loop;

  insert into public.audit_events (
    actor_profile_id, action, entity_type, entity_id, after_data
  )
  values (
    actor_profile_id,
    'import.committed',
    'course_run',
    target_course_run_id::text,
    jsonb_build_object(
      'created', created,
      'updated', updated,
      'enrolled', enrolled,
      'skipped', skipped
    )
  );

  return jsonb_build_object(
    'created', created,
    'updated', updated,
    'enrolled', enrolled,
    'skipped', skipped
  );
end;
$$;

revoke all on function public.commit_checkin_import(uuid, jsonb)
  from public, anon, authenticated;
grant execute on function public.commit_checkin_import(uuid, jsonb)
  to authenticated;
