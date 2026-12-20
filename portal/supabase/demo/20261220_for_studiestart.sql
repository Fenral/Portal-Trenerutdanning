-- «Før studiestart» i demoen: et nytt Trener 3-kull som ikke har startet.
--
-- Sivert 20.12.2026: «På student og kurslærer. Legg inn en toggle på demo som
-- viser hvordan det ser ut før man starter et studie og en hvor man er midt
-- inne i det.» Bryteren i demomenyen bytter mellom disse brukerne:
--
--   Midt i studiet   Selma Dahl og Liv Trener 3 på Trener 3 · 2026–2027
--   Før studiestart  Vilde Vår og Tor Trener 3 på Trener 3 · 2027–2028
--
-- Det nye kullet starter 14. februar 2027. Samlingene og læringsløpet er
-- kopiert fra 2026–2027-kullet og flyttet 364 dager (samme ukedag). Ingen har
-- gjort noe ennå: ingen fullførte temaer, ingen innleveringer, ingen praksis.
-- I tillegg til Vilde er 14 av de oppdiktede Trener 2-deltakerne påmeldt, så
-- kurslæreren har en deltakerliste å se på før start.
--
-- KUN FOR DEMODATABASEN (og lokal database med demodata). Alle navn er
-- oppdiktet. Krever seed.sql; uten 20261219_demodeltakere.sql blir Vilde
-- eneste deltaker på kullet. Trygg å kjøre
-- flere ganger.

do $$
declare
  admin_user constant uuid := 'd0000000-0000-0000-0000-000000000001';
  admin_id constant uuid := 'c0000000-0000-0000-0000-000000000001';
  vilde_user constant uuid := 'd0000000-0000-0000-0000-000000000040';
  vilde_id constant uuid := 'c0000000-0000-0000-0000-000000000040';
  tor_user constant uuid := 'd0000000-0000-0000-0000-000000000041';
  tor_id constant uuid := 'c0000000-0000-0000-0000-000000000041';

  source_run constant uuid := 'b1030000-0000-0000-0000-000000000001';
  t2_run constant uuid := 'b1020000-0000-0000-0000-000000000001';
  new_run constant uuid := 'b1030000-0000-0000-0000-000000000002';
  shift constant integer := 364;
  new_path uuid;
  enrollment record;
begin
  ---------------------------------------------------------------------------
  -- Brukerne: Vilde Vår (deltaker) og Tor Trener 3 (kursleder).
  ---------------------------------------------------------------------------
  insert into auth.users (
    instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
    confirmation_token, recovery_token, email_change_token_new, email_change,
    raw_app_meta_data, raw_user_meta_data, created_at, updated_at
  )
  select '00000000-0000-0000-0000-000000000000'::uuid, u.id, 'authenticated',
    'authenticated', u.email,
    -- Tilfeldig passord: demoen logger inn med /test-login, ikke passord.
    extensions.crypt(gen_random_uuid()::text, extensions.gen_salt('bf')),
    now(), '', '', '', '',
    jsonb_build_object('provider', 'email', 'providers', jsonb_build_array('email')),
    jsonb_build_object('full_name', u.name, 'email_verified', true),
    now(), now()
  from (values
    (vilde_user, 'vilde.var@nivaa.invalid', 'Vilde Vår'),
    (tor_user, 'tor.t3@nivaa.invalid', 'Tor Trener 3')
  ) as u(id, email, name)
  where not exists (select 1 from auth.users where id = u.id);

  insert into auth.identities (
    id, user_id, identity_data, provider, provider_id, created_at, updated_at
  )
  select u.identity_id, u.id,
    jsonb_build_object('sub', u.id, 'email', u.email,
      'email_verified', true, 'phone_verified', false),
    'email', u.id::text, now(), now()
  from (values
    ('e0000000-0000-0000-0000-000000000040'::uuid, vilde_user, 'vilde.var@nivaa.invalid'),
    ('e0000000-0000-0000-0000-000000000041'::uuid, tor_user, 'tor.t3@nivaa.invalid')
  ) as u(identity_id, id, email)
  where not exists (select 1 from auth.identities where id = u.identity_id);

  insert into public.profiles (id, display_name, normalized_email, club_name, birth_year)
  values
    (vilde_id, 'Vilde Vår', 'vilde.var@nivaa.invalid', 'Bærum GK', 1996),
    (tor_id, 'Tor Trener 3', 'tor.t3@nivaa.invalid', 'Oslo GK', 1979)
  on conflict (id) do nothing;

  insert into public.user_accounts (user_id, profile_id, normalized_email)
  values
    (vilde_user, vilde_id, 'vilde.var@nivaa.invalid'),
    (tor_user, tor_id, 'tor.t3@nivaa.invalid')
  on conflict (user_id) do nothing;

  ---------------------------------------------------------------------------
  -- Kullet og samlingene (samme plan som 2026–2027, ett år senere).
  ---------------------------------------------------------------------------
  insert into public.course_runs (
    id, template_id, title, start_year, starts_on, ends_on, status
  )
  select new_run, template_id, 'Trener 3 · 2027–2028', 2027,
    starts_on + shift, ends_on + shift, 'active'
  from public.course_runs
  where id = source_run
  on conflict (id) do nothing;

  insert into public.course_sessions (
    id, course_run_id, title, starts_at, ends_at, location_text, sort_order,
    session_type, is_required
  )
  select
    ('f1030000-0000-0000-0000-0000000000' || lpad((10 + sort_order)::text, 2, '0'))::uuid,
    new_run, title, starts_at + make_interval(days => shift),
    ends_at + make_interval(days => shift), location_text, sort_order,
    session_type, is_required
  from public.course_sessions
  where course_run_id = source_run
  on conflict (id) do nothing;

  ---------------------------------------------------------------------------
  -- Læringsløpet: kopieres som administrator og publiseres.
  ---------------------------------------------------------------------------
  select id into new_path from public.learning_paths where course_run_id = new_run;
  if new_path is null then
    perform set_config(
      'request.jwt.claims',
      jsonb_build_object('sub', admin_user, 'role', 'authenticated')::text,
      true
    );
    new_path := public.copy_learning_path(source_run, new_run);
    perform set_config('request.jwt.claims', '', true);
  end if;

  update public.learning_paths
  set status = 'published', published_by = admin_id, published_at = now()
  where id = new_path and status = 'draft';

  ---------------------------------------------------------------------------
  -- Roller og påmeldinger.
  ---------------------------------------------------------------------------
  insert into public.role_assignments (profile_id, role, course_run_id, granted_by)
  select tor_id, 'course_lead', new_run, admin_id
  where not exists (
    select 1 from public.role_assignments
    where profile_id = tor_id and role = 'course_lead'
      and course_run_id = new_run and revoked_at is null
  );

  -- Vilde og 14 av de oppdiktede Trener 2-deltakerne (seed-brukerne holdes
  -- utenfor, så andre demovisninger ikke endrer seg).
  insert into public.enrollments (course_run_id, profile_id, status)
  select new_run, chosen.profile_id, 'active'
  from (
    select vilde_id as profile_id
    union all
    (
      select e.profile_id
      from public.enrollments as e
      where e.course_run_id = t2_run
        and e.status = 'active'
        and e.profile_id::text not like 'c0000000-%'
      order by e.profile_id
      limit 14
    )
  ) as chosen
  on conflict (course_run_id, profile_id) do nothing;

  insert into public.role_assignments (profile_id, role, course_run_id, granted_by)
  select e.profile_id, 'student', new_run, admin_id
  from public.enrollments as e
  where e.course_run_id = new_run
    and not exists (
      select 1 from public.role_assignments as r
      where r.profile_id = e.profile_id and r.role = 'student'
        and r.course_run_id = new_run and r.revoked_at is null
    );

  for enrollment in
    select id from public.enrollments where course_run_id = new_run
  loop
    perform private.refresh_enrollment_progress(enrollment.id, new_path);
  end loop;

  ---------------------------------------------------------------------------
  -- Én festet velkomstbeskjed på Tavla.
  ---------------------------------------------------------------------------
  insert into public.course_announcements (
    id, course_run_id, author_profile_id, author_name, title, body, pinned,
    visible_until, created_at
  )
  values (
    'd7a00000-0000-0000-0000-000000000011', new_run, admin_id,
    'Trenerutdanningen', 'Ta med utstyr og spillere til samling 1',
    'Vi er på banen hele ettermiddagen, så ta med egne køller og klær for vær og vind. Ta gjerne med en spiller du trener; meld fra i Meldinger innen 1. februar.',
    true, '2027-02-14', now() - interval '3 days'
  )
  -- Hjem viser datoen og hva du skal gjøre før samling 1 i nedtellingen, så
  -- beskjeden handler om noe annet (praktisk info) og gjentar den ikke.
  on conflict (id) do update
  set title = excluded.title, body = excluded.body;
end;
$$;
