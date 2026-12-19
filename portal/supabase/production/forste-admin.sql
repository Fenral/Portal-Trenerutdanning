-- Oppretter den første utdanningsansvarlige (administrator) i en ny
-- produksjonsdatabase, slik at noen kan logge inn og opprette resten.
--
-- Kjøres som rollen postgres ETTER innhold.sql (systemprofilen må finnes).
--
-- FØR DU KJØRER: bytt de tre verdiene merket FYLL_INN nedenfor. Skriptet
-- stopper hvis en av dem står urørt. Engangspassordet må byttes ved første
-- innlogging (must_change_password), så det kan sendes til personen.
-- Ikke lagre filen med ekte navn, adresse eller passord i git.
--
-- Trygt å kjøre på nytt: finnes det allerede en innlogging eller profil med
-- adressen, stopper skriptet uten å endre noe.

begin;

create temporary table ny_admin on commit drop as
select
  'FYLL_INN_NAVN'::text as navn,                  -- f.eks. Fornavn Etternavn
  lower(btrim('FYLL_INN_EPOST'::text)) as epost,  -- innloggingsadressen
  'FYLL_INN_ENGANGSPASSORD'::text as passord;     -- minst 12 tegn, maks 72

do $$
declare
  -- Samme systemprofil som i innhold.sql.
  systemprofil constant uuid := 'c0000000-0000-0000-0000-00000000aaaa';
  inn record;
  ny_bruker uuid := gen_random_uuid();
  ny_profil uuid := gen_random_uuid();
begin
  select * into inn from ny_admin;

  if inn.navn like 'FYLL_INN%'
    or inn.epost like 'fyll_inn%'
    or inn.passord like 'FYLL_INN%'
  then
    raise exception 'Bytt FYLL_INN-verdiene øverst i filen før du kjører den.';
  end if;

  if char_length(inn.passord) < 12 or char_length(inn.passord) > 72 then
    raise exception 'Engangspassordet må være mellom 12 og 72 tegn.';
  end if;

  if not exists (select 1 from public.profiles where id = systemprofil) then
    raise exception 'Systemprofilen mangler. Kjør innhold.sql først.';
  end if;

  if exists (select 1 from auth.users where lower(email) = inn.epost)
    or exists (select 1 from public.profiles where normalized_email = inn.epost)
  then
    raise exception 'Det finnes allerede en innlogging eller profil for %.', inn.epost;
  end if;

  -- Innlogging med e-post og passord, slik seed.sql oppretter demobrukerne
  -- (bcrypt via pgcrypto). must_change_password tvinger passordbytte.
  insert into auth.users (
    instance_id, id, aud, role, email, encrypted_password,
    email_confirmed_at, confirmation_token, recovery_token,
    email_change_token_new, email_change,
    raw_app_meta_data, raw_user_meta_data, created_at, updated_at
  )
  values (
    '00000000-0000-0000-0000-000000000000', ny_bruker,
    'authenticated', 'authenticated', inn.epost,
    extensions.crypt(inn.passord, extensions.gen_salt('bf')),
    now(), '', '', '', '',
    jsonb_build_object(
      'provider', 'email',
      'providers', jsonb_build_array('email'),
      'must_change_password', true
    ),
    jsonb_build_object('full_name', inn.navn, 'email_verified', true),
    now(), now()
  );

  insert into auth.identities (
    id, user_id, identity_data, provider, provider_id, created_at, updated_at
  )
  values (
    gen_random_uuid(), ny_bruker,
    jsonb_build_object(
      'sub', ny_bruker, 'email', inn.epost,
      'email_verified', true, 'phone_verified', false
    ),
    'email', ny_bruker::text, now(), now()
  );

  insert into public.profiles (id, display_name, normalized_email)
  values (ny_profil, btrim(inn.navn), inn.epost);

  insert into public.user_accounts (user_id, profile_id, normalized_email)
  values (ny_bruker, ny_profil, inn.epost);

  insert into public.role_assignments (profile_id, role, granted_by)
  values (ny_profil, 'administrator', systemprofil);

  raise notice 'Opprettet administrator % (bruker %, profil %).',
    inn.epost, ny_bruker, ny_profil;
end;
$$;

commit;
