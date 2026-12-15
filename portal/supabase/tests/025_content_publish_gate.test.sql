begin;

select plan(16);

-- UU-01/P1: publiseringsporten skal ligge i DATABASEN, ikke bare som en
-- if-sjekk i server-actionen. publish_content/publish_content_and_rebind har
-- «grant execute to authenticated», så en redaktør kan kalle RPC-en direkte.
-- Denne filen beviser at porten holder uansett vei inn (RPC og rå SQL), at
-- captionsAssetId må peke på en faktisk ren VTT-rad, og at studenten faktisk
-- FÅR lese tekstsporet etterpå (R1/R2).

select ok(
  to_regprocedure('private.assert_content_document_publishable(jsonb)')
    is not null,
  'publiseringsporten finnes som databasefunksjon'
);
select ok(
  not has_function_privilege(
    'authenticated',
    'private.assert_content_document_publishable(jsonb)',
    'EXECUTE'
  ),
  'porten er ikke kallbar direkte av authenticated'
);
select ok(
  exists (
    select 1
    from pg_trigger
    where tgname = 'content_revisions_publish_gate'
      and tgrelid = 'public.content_revisions'::regclass
      and not tgisinternal
  ),
  'porten er koblet på content_revisions som trigger'
);

insert into auth.users (id, email, email_confirmed_at)
values
  ('25000000-0000-0000-0000-000000000001', 'gate-admin@example.invalid', now()),
  (
    '25000000-0000-0000-0000-000000000002',
    'gate-student@example.invalid',
    now()
  ),
  (
    '25000000-0000-0000-0000-000000000003',
    'gate-outsider@example.invalid',
    now()
  );

insert into public.profiles (id, display_name, normalized_email)
values
  (
    '15000000-0000-0000-0000-000000000001',
    'Portadministrator',
    'gate-admin@example.invalid'
  ),
  (
    '15000000-0000-0000-0000-000000000002',
    'Portstudent',
    'gate-student@example.invalid'
  ),
  (
    '15000000-0000-0000-0000-000000000003',
    'Utenforstående',
    'gate-outsider@example.invalid'
  );

insert into public.user_accounts (user_id, profile_id, normalized_email)
values
  (
    '25000000-0000-0000-0000-000000000001',
    '15000000-0000-0000-0000-000000000001',
    'gate-admin@example.invalid'
  ),
  (
    '25000000-0000-0000-0000-000000000002',
    '15000000-0000-0000-0000-000000000002',
    'gate-student@example.invalid'
  ),
  (
    '25000000-0000-0000-0000-000000000003',
    '15000000-0000-0000-0000-000000000003',
    'gate-outsider@example.invalid'
  );

insert into public.role_assignments (profile_id, role, granted_by)
values (
  '15000000-0000-0000-0000-000000000001',
  'administrator',
  '15000000-0000-0000-0000-000000000001'
);

insert into public.course_templates (id, code, title, level)
values (
  '35000000-0000-0000-0000-000000000001',
  'GATE_T1',
  'Porttest Trener 1',
  1
);

insert into public.course_runs (
  id,
  template_id,
  title,
  start_year,
  starts_on,
  ends_on,
  status
)
values
  (
    '45000000-0000-0000-0000-000000000001',
    '35000000-0000-0000-0000-000000000001',
    'Porttest 2027',
    2027,
    '2027-02-03',
    '2027-10-31',
    'active'
  ),
  -- Nabokurset. Den negative kontrollen under må være en student som FAKTISK
  -- er påmeldt noe — en bruker uten enrollment i det hele tatt ville også
  -- passert en policy som bare krevde «påmeldt et eller annet kurs».
  (
    '45000000-0000-0000-0000-000000000002',
    '35000000-0000-0000-0000-000000000001',
    'Porttest nabokurs 2027',
    2027,
    '2027-02-03',
    '2027-10-31',
    'active'
  );

insert into public.enrollments (id, course_run_id, profile_id, status)
values
  (
    '65000000-0000-0000-0000-000000000001',
    '45000000-0000-0000-0000-000000000001',
    '15000000-0000-0000-0000-000000000002',
    'active'
  ),
  (
    '65000000-0000-0000-0000-000000000002',
    '45000000-0000-0000-0000-000000000002',
    '15000000-0000-0000-0000-000000000003',
    'active'
  );

-- Mediefiler: fagvideo, ren VTT, en PDF og en VTT som ikke er ferdig skannet.
insert into public.media_assets (
  id,
  storage_path,
  original_filename,
  mime_type,
  byte_size,
  sha256,
  scan_status,
  scanned_at,
  uploaded_by
)
values
  (
    '85000000-0000-0000-0000-000000000001',
    'gate/porttest-fagvideo.mp4',
    'porttest-fagvideo.mp4',
    'video/mp4',
    2048,
    repeat('a', 64),
    'clean',
    now(),
    '15000000-0000-0000-0000-000000000001'
  ),
  (
    '85000000-0000-0000-0000-000000000002',
    'gate/porttest-fagvideo.vtt',
    'porttest-fagvideo.vtt',
    'text/vtt',
    512,
    repeat('b', 64),
    'clean',
    now(),
    '15000000-0000-0000-0000-000000000001'
  ),
  (
    '85000000-0000-0000-0000-000000000003',
    'gate/porttest-kursnotat.pdf',
    'porttest-kursnotat.pdf',
    'application/pdf',
    1024,
    repeat('c', 64),
    'clean',
    now(),
    '15000000-0000-0000-0000-000000000001'
  ),
  (
    '85000000-0000-0000-0000-000000000004',
    'gate/porttest-uskannet.vtt',
    'porttest-uskannet.vtt',
    'text/vtt',
    512,
    repeat('d', 64),
    'quarantined',
    null,
    '15000000-0000-0000-0000-000000000001'
  );

-- R2: et ekte storage-objekt for VTT-en. Uten select-policyen på
-- storage.objects feiler createSignedUrl for ALLE roller på ikke-demo-stier.
insert into storage.objects (bucket_id, name, owner, metadata)
values (
  'learning-resources',
  'gate/porttest-fagvideo.vtt',
  null,
  '{"mimetype":"text/vtt"}'::jsonb
);

insert into public.content_items (id, kind, slug, title, created_by)
values (
  '55000000-0000-0000-0000-000000000001',
  'lesson',
  'porttest-fagvideo',
  'Porttest fagvideo',
  '15000000-0000-0000-0000-000000000001'
);

insert into public.content_revisions (
  id,
  content_item_id,
  revision_number,
  status,
  document,
  change_note,
  created_by
)
values (
  '75000000-0000-0000-0000-000000000001',
  '55000000-0000-0000-0000-000000000001',
  1,
  'draft',
  jsonb_build_object(
    'locale', 'nb-NO',
    'format', 'short_page',
    'blocks', jsonb_build_array(
      jsonb_build_object('type', 'heading', 'level', 2, 'text', 'Fagvideo'),
      jsonb_build_object(
        'type', 'paragraph',
        'text', 'Videoen viser hvordan øvelsen gjennomføres.'
      ),
      jsonb_build_object(
        'type', 'video',
        'provider', 'uploaded',
        'assetId', '85000000-0000-0000-0000-000000000001',
        'required', true
      )
    )
  ),
  'Kladd uten teksting',
  '15000000-0000-0000-0000-000000000001'
);

-- Hjelper: bytt ut tekstingsreferansen i videoblokken (blokk 2).
create function pg_temp.set_captions(captions text)
returns void
language sql
as $$
  update public.content_revisions
  set document = case
    when captions is null
      then document #- '{blocks,2,captionsAssetId}'
    else jsonb_set(
      document,
      '{blocks,2,captionsAssetId}',
      to_jsonb(captions)
    )
  end
  where id = '75000000-0000-0000-0000-000000000001';
$$;

-- 1) Rå RPC-kall som redaktør: porten skal stoppe publiseringen, ikke bare
--    server-actionen som redaktørflaten går gjennom.
set local role authenticated;
select set_config(
  'request.jwt.claim.sub',
  '25000000-0000-0000-0000-000000000001',
  true
);

select throws_ok(
  $$
    select public.publish_content_and_rebind(
      '55000000-0000-0000-0000-000000000001',
      '15000000-0000-0000-0000-000000000001',
      'Forsøk uten teksting',
      array['45000000-0000-0000-0000-000000000001'::uuid]
    )
  $$,
  'P0001',
  'CONTENT_PUBLISH_BLOCKED: obligatorisk video mangler teksting',
  'rå RPC kan ikke publisere obligatorisk video uten teksting'
);

reset role;

-- 2) Rå SQL som superbruker: porten ligger i databasen, ikke i RPC-en.
select throws_ok(
  $$
    update public.content_revisions
    set status = 'published'
    where id = '75000000-0000-0000-0000-000000000001'
  $$,
  'P0001',
  'CONTENT_PUBLISH_BLOCKED: obligatorisk video mangler teksting',
  'rå SQL-oppdatering kan heller ikke publisere uten teksting'
);

-- 3) Oppdiktet UUID: riktig format, ingen rad. Dette passerte zod-schemaet.
select pg_temp.set_captions('85000000-0000-0000-0000-0000000000ff');
select throws_ok(
  $$
    update public.content_revisions
    set status = 'published'
    where id = '75000000-0000-0000-0000-000000000001'
  $$,
  'P0001',
  'CONTENT_PUBLISH_BLOCKED: teksting peker ikke på en ren VTT-fil',
  'oppdiktet captionsAssetId passerer ikke porten'
);

-- 4) Ekte rad, men feil filtype (kurs-PDF som «teksting»).
select pg_temp.set_captions('85000000-0000-0000-0000-000000000003');
select throws_ok(
  $$
    update public.content_revisions
    set status = 'published'
    where id = '75000000-0000-0000-0000-000000000001'
  $$,
  'P0001',
  'CONTENT_PUBLISH_BLOCKED: teksting peker ikke på en ren VTT-fil',
  'en PDF kan ikke brukes som teksting'
);

-- 5) Ekte VTT, men ikke ferdig viruskontrollert.
select pg_temp.set_captions('85000000-0000-0000-0000-000000000004');
select throws_ok(
  $$
    update public.content_revisions
    set status = 'published'
    where id = '75000000-0000-0000-0000-000000000001'
  $$,
  'P0001',
  'CONTENT_PUBLISH_BLOCKED: teksting peker ikke på en ren VTT-fil',
  'uskannet VTT passerer ikke porten'
);

select is(
  (
    select status::text
    from public.content_revisions
    where id = '75000000-0000-0000-0000-000000000001'
  ),
  'draft',
  'ingen av de avviste forsøkene publiserte revisjonen'
);

-- 6) Ren, ekte VTT: porten slipper gjennom — kravet er mulig å innfri.
select pg_temp.set_captions('85000000-0000-0000-0000-000000000002');

set local role authenticated;
select set_config(
  'request.jwt.claim.sub',
  '25000000-0000-0000-0000-000000000001',
  true
);

select lives_ok(
  $$
    select public.publish_content_and_rebind(
      '55000000-0000-0000-0000-000000000001',
      '15000000-0000-0000-0000-000000000001',
      'Publisert med teksting',
      array['45000000-0000-0000-0000-000000000001'::uuid]
    )
  $$,
  'tekstet obligatorisk video kan publiseres'
);

reset role;

select is(
  (
    select document #>> '{blocks,2,captionsAssetId}'
    from public.content_revisions
    where content_item_id = '55000000-0000-0000-0000-000000000001'
      and status = 'published'
  ),
  '85000000-0000-0000-0000-000000000002',
  'den publiserte revisjonen bærer tekstingen'
);

-- R1: studenten på kurset må faktisk kunne LESE både video og tekstspor.
-- Uten policyen ga /resources/<id> 404 og tekstingskravet var teoretisk.
set local role authenticated;
select set_config(
  'request.jwt.claim.sub',
  '25000000-0000-0000-0000-000000000002',
  true
);

select is(
  (
    select count(*)::integer
    from public.media_assets
    where id in (
      '85000000-0000-0000-0000-000000000001',
      '85000000-0000-0000-0000-000000000002'
    )
  ),
  2,
  'studenten på kurset ser både fagvideoen og tekstsporet'
);
select is(
  (
    select count(*)::integer
    from public.media_assets
    where id = '85000000-0000-0000-0000-000000000003'
  ),
  0,
  'tilgangen utvides ikke til medier utenfor det publiserte dokumentet'
);
select is(
  (
    select count(*)::integer
    from storage.objects
    where bucket_id = 'learning-resources'
      and name = 'gate/porttest-fagvideo.vtt'
  ),
  1,
  'studenten kan signere storage-objektet bak tekstsporet (R2)'
);

reset role;

-- Negativ kontroll: en student på NABOKURSET, som dokumentet ikke er bundet
-- til. Tilgangen arver content_revisions' kursbinding, ikke bare «innlogget».
set local role authenticated;
select set_config(
  'request.jwt.claim.sub',
  '25000000-0000-0000-0000-000000000003',
  true
);

select is(
  (
    select count(*)::integer
    from public.media_assets
    where id in (
      '85000000-0000-0000-0000-000000000001',
      '85000000-0000-0000-0000-000000000002'
    )
  ),
  0,
  'en student på et annet kurs ser ikke medier fra dette kursets innhold'
);
select is(
  (
    select count(*)::integer
    from storage.objects
    where bucket_id = 'learning-resources'
      and name = 'gate/porttest-fagvideo.vtt'
  ),
  0,
  'storage-policyen arver samme scope som media_assets'
);

reset role;

select * from finish();
rollback;
