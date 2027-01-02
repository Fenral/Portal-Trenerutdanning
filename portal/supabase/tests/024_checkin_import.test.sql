-- ADM-02: gjennomføring av import er idempotent.

begin;

select plan(18);

select has_function('public', 'commit_checkin_import', 'commit_checkin_import exists');

insert into auth.users (id, email, email_confirmed_at)
values
  ('2c000000-0000-0000-0000-000000000001', 'imp-admin@example.invalid', now()),
  ('2c000000-0000-0000-0000-000000000002', 'imp-student@example.invalid', now());

insert into public.profiles (id, display_name, normalized_email)
values
  ('1c000000-0000-0000-0000-000000000001', 'Import Admin', 'imp-admin@example.invalid'),
  ('1c000000-0000-0000-0000-000000000002', 'Import Student', 'imp-student@example.invalid');

insert into public.user_accounts (user_id, profile_id, normalized_email, is_active)
values
  ('2c000000-0000-0000-0000-000000000001', '1c000000-0000-0000-0000-000000000001', 'imp-admin@example.invalid', true),
  ('2c000000-0000-0000-0000-000000000002', '1c000000-0000-0000-0000-000000000002', 'imp-student@example.invalid', true);

insert into public.role_assignments (profile_id, role, granted_by)
values ('1c000000-0000-0000-0000-000000000001', 'administrator', '1c000000-0000-0000-0000-000000000001');

insert into public.course_templates (id, code, title, level)
values ('3c000000-0000-0000-0000-000000000001', 'IMP1', 'Importkurs', 1);

insert into public.course_runs
  (id, template_id, title, start_year, starts_on, ends_on, status)
values (
  '4c000000-0000-0000-0000-000000000001',
  '3c000000-0000-0000-0000-000000000001',
  'Importkurs 2026', 2026, date '2026-01-10', date '2026-12-10', 'active'
);

-- En vanlig deltaker kan ikke importere.
set local role authenticated;
select set_config(
  'request.jwt.claim.sub', '2c000000-0000-0000-0000-000000000002', true
);
select throws_ok(
  $$select public.commit_checkin_import(
      '4c000000-0000-0000-0000-000000000001', '[]'::jsonb)$$,
  '42501', 'IMPORT_FORBIDDEN',
  'a participant cannot commit an import'
);

select set_config(
  'request.jwt.claim.sub', '2c000000-0000-0000-0000-000000000001', true
);

-- Første kjøring: to nye deltakere. «Uendret» og «avvist» skal ikke røres.
select is(
  (select public.commit_checkin_import(
    '4c000000-0000-0000-0000-000000000001',
    $json$[
      {"status":"ny","displayName":"Ola Hansen","email":"ola@import.invalid","clubName":"Oslo GK","birthYear":1985},
      {"status":"ny","displayName":"Kari Nordmann","email":"kari@import.invalid","clubName":"Losby GK","birthYear":null},
      {"status":"uendret","displayName":"Skal Ikke Skrives","email":"nei@import.invalid","clubName":"X","birthYear":null},
      {"status":"avvist","displayName":"","email":"","clubName":"","birthYear":null}
    ]$json$::jsonb
  ) ->> 'created')::int,
  2,
  'first run creates the two new participants'
);

reset role;

select is(
  (select count(*)::int from public.enrollments
    where course_run_id = '4c000000-0000-0000-0000-000000000001'),
  2,
  'both are enrolled on the course run'
);

select is(
  (select count(*)::int from public.profiles
    where normalized_email = 'nei@import.invalid'),
  0,
  'a row marked uendret is never written'
);

-- ANDRE kjøring med samme fil: null endringer. Dette er ADM-02s kjernekrav.
set local role authenticated;
select set_config(
  'request.jwt.claim.sub', '2c000000-0000-0000-0000-000000000001', true
);

select is(
  (select public.commit_checkin_import(
    '4c000000-0000-0000-0000-000000000001',
    $json$[
      {"status":"oppdater","displayName":"Ola Hansen","email":"ola@import.invalid","clubName":"Oslo GK","birthYear":1985},
      {"status":"oppdater","displayName":"Kari Nordmann","email":"kari@import.invalid","clubName":"Losby GK","birthYear":null}
    ]$json$::jsonb
  ))::text,
  '{"created": 0, "mentors": 0, "skipped": 0, "updated": 0, "enrolled": 0}',
  'ADM-02: the second run with the same data changes nothing'
);

-- En reell endring skal fortsatt gå gjennom.
select is(
  (select public.commit_checkin_import(
    '4c000000-0000-0000-0000-000000000001',
    $json$[
      {"status":"oppdater","displayName":"Ola Hansen","email":"ola@import.invalid","clubName":"Bergen GK","birthYear":1985}
    ]$json$::jsonb
  ) ->> 'updated')::int,
  1,
  'a genuine change is still applied'
);

reset role;

select is(
  (select club_name from public.profiles
    where normalized_email = 'ola@import.invalid'),
  'Bergen GK',
  'the changed club is stored'
);

select is(
  (select count(*)::int from public.audit_events
    where action = 'import.committed'
      and entity_id = '4c000000-0000-0000-0000-000000000001'),
  3,
  'every commit writes an audit event'
);

-- Mentoren følger med påmeldingslista.
create function pg_temp.import_mentor(mentor_name text, mentor_email text)
returns int language sql as $$
  select (public.commit_checkin_import(
    '4c000000-0000-0000-0000-000000000001',
    jsonb_build_array(jsonb_build_object(
      'status', 'oppdater', 'displayName', 'Ola Hansen',
      'email', 'ola@import.invalid', 'clubName', 'Bergen GK', 'birthYear', 1985,
      'mentorName', mentor_name, 'mentorEmail', mentor_email))
  ) ->> 'mentors')::int
$$;
set local role authenticated;
select is(pg_temp.import_mentor('Per Mentor', 'Per@Klubb.invalid'), 1,
  'the mentor from the list is stored');
select is(pg_temp.import_mentor('Per Mentor', 'per@klubb.invalid'), 0,
  'importing the same mentor again changes nothing');
select is(pg_temp.import_mentor('Per Mentor', null), 0,
  'a list without the address keeps the one we have');
select is(pg_temp.import_mentor(null, null), 0,
  'a list without mentors does not remove them');
reset role;
select is(
  (select supervisor.full_name || ':' || supervisor.email || ':' || supervisor.added_by_student
    from public.practice_supervisors as supervisor
    join public.enrollments as enrollment on enrollment.id = supervisor.enrollment_id
    join public.profiles as profile on profile.id = enrollment.profile_id
    where profile.normalized_email = 'ola@import.invalid'),
  'Per Mentor:per@klubb.invalid:false',
  'name and normalized address are on the enrollment'
);

-- Navn, e-post og mobil er nok. Det lista ikke oppgir, beholdes.
create function pg_temp.import_phone(mobile text)
returns int language sql as $$
  select (public.commit_checkin_import(
    '4c000000-0000-0000-0000-000000000001',
    jsonb_build_array(jsonb_build_object(
      'status', 'oppdater', 'displayName', 'Ola Hansen',
      'email', 'ola@import.invalid', 'phone', mobile))
  ) ->> 'updated')::int
$$;
set local role authenticated;
select is(pg_temp.import_phone('900 00 000'), 1, 'the mobile number is stored');
select is(pg_temp.import_phone('900 00 000'), 0,
  'importing the same number again changes nothing');
select is(pg_temp.import_phone(null), 0,
  'a list without the number changes nothing');
reset role;
select is(
  (select club_name || ':' || phone || ':' || birth_year from public.profiles
    where normalized_email = 'ola@import.invalid'),
  'Bergen GK:900 00 000:1985',
  'club, mobile and birth year survive a list without them'
);

select finish();

rollback;
