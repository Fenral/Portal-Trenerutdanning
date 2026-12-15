-- Attestanter (SIV-03/SIV-04) og herdet anonymisering (SIK-01/SIK-02/SIK-03).

begin;

select plan(26);

select has_table('public', 'practice_attestors', 'practice_attestors table exists');
select has_table(
  'public', 'person_anonymization_approvals',
  'person_anonymization_approvals table exists'
);

select ok(
  not has_table_privilege('anon', 'public.practice_attestors', 'SELECT'),
  'anonymous callers cannot read attestors'
);
select ok(
  not has_table_privilege('authenticated', 'public.practice_attestors', 'UPDATE'),
  'attestors cannot be edited in place, only added and removed'
);

-- Testdata: administratorene A1/A2, kurslærer T, studentene S1 (kurs A) og
-- S2 (kurs B), med en praksisøkt og en attestant på S1.

insert into auth.users (id, email, email_confirmed_at)
values
  ('29000000-0000-0000-0000-000000000001', 'att-admin1@example.invalid', now()),
  ('29000000-0000-0000-0000-000000000002', 'att-admin2@example.invalid', now()),
  ('29000000-0000-0000-0000-000000000003', 'att-teacher@example.invalid', now()),
  ('29000000-0000-0000-0000-000000000004', 'att-student1@example.invalid', now()),
  ('29000000-0000-0000-0000-000000000005', 'att-student2@example.invalid', now());

insert into public.profiles (id, display_name, normalized_email)
values
  ('19000000-0000-0000-0000-000000000001', 'Att Admin 1', 'att-admin1@example.invalid'),
  ('19000000-0000-0000-0000-000000000002', 'Att Admin 2', 'att-admin2@example.invalid'),
  ('19000000-0000-0000-0000-000000000003', 'Att Laerer', 'att-teacher@example.invalid'),
  ('19000000-0000-0000-0000-000000000004', 'Att Student 1', 'att-student1@example.invalid'),
  ('19000000-0000-0000-0000-000000000005', 'Att Student 2', 'att-student2@example.invalid');

insert into public.user_accounts
  (user_id, profile_id, normalized_email, is_active)
values
  ('29000000-0000-0000-0000-000000000001', '19000000-0000-0000-0000-000000000001', 'att-admin1@example.invalid', true),
  ('29000000-0000-0000-0000-000000000002', '19000000-0000-0000-0000-000000000002', 'att-admin2@example.invalid', true),
  ('29000000-0000-0000-0000-000000000003', '19000000-0000-0000-0000-000000000003', 'att-teacher@example.invalid', true),
  ('29000000-0000-0000-0000-000000000004', '19000000-0000-0000-0000-000000000004', 'att-student1@example.invalid', true),
  ('29000000-0000-0000-0000-000000000005', '19000000-0000-0000-0000-000000000005', 'att-student2@example.invalid', true);

insert into public.role_assignments (profile_id, role, granted_by)
values
  ('19000000-0000-0000-0000-000000000001', 'administrator', '19000000-0000-0000-0000-000000000001'),
  ('19000000-0000-0000-0000-000000000002', 'administrator', '19000000-0000-0000-0000-000000000001');

-- ---------------------------------------------------------------------------
-- SIK-03: saksnummerformatet håndheves av et databasedomene.
-- ---------------------------------------------------------------------------

select throws_ok(
  $$select 'Sletting av Kari Nordmann etter telefon'::public.case_reference$$,
  '23514',
  null,
  'free text with a person name is rejected by the domain constraint'
);
select lives_ok(
  $$select 'NGF-2026-1234'::public.case_reference$$,
  'a well-formed case number is accepted'
);

-- ---------------------------------------------------------------------------
-- SIK-01: godkjenningsraden kan bare skrives av godkjenneren selv.
-- ---------------------------------------------------------------------------

set local role authenticated;
select set_config(
  'request.jwt.claim.sub', '29000000-0000-0000-0000-000000000001', true
);

select throws_ok(
  $$insert into public.person_anonymization_approvals
      (target_profile_id, approver_profile_id, case_reference)
    values
      ('19000000-0000-0000-0000-000000000004',
       '19000000-0000-0000-0000-000000000002', 'NGF-2026-1')$$,
  '42501',
  null,
  'an administrator cannot write an approval in another administrator name'
);

select lives_ok(
  $$insert into public.person_anonymization_approvals
      (target_profile_id, approver_profile_id, case_reference)
    values
      ('19000000-0000-0000-0000-000000000004',
       '19000000-0000-0000-0000-000000000001', 'NGF-2026-1')$$,
  'an administrator can record their own approval'
);

-- Uten en godkjenning fra en ANNEN administrator kommer man ikke videre:
-- A1 har godkjent selv, men A1 er også utføreren.
select throws_ok(
  $$select public.anonymize_person(
      '19000000-0000-0000-0000-000000000004',
      'NGF-2026-1',
      '19000000-0000-0000-0000-000000000001')$$,
  '22023', 'ANONYMIZE_APPROVER_MUST_DIFFER',
  'one administrator alone cannot complete an anonymization'
);

-- A1 peker på A2 som godkjenner, men A2 har ikke godkjent i egen sesjon.
select throws_ok(
  $$select public.anonymize_person(
      '19000000-0000-0000-0000-000000000004',
      'NGF-2026-1',
      '19000000-0000-0000-0000-000000000002')$$,
  '42501', 'ANONYMIZE_APPROVAL_MISSING',
  'naming an approver in a dropdown is not enough without their own session'
);

-- Feil saksnummerformat stoppes av domenet, via funksjonen.
select throws_ok(
  $$select public.anonymize_person(
      '19000000-0000-0000-0000-000000000004',
      'Sletting av Att Student 1',
      '19000000-0000-0000-0000-000000000002')$$,
  '22023', 'ANONYMIZE_CASE_REFERENCE_FORMAT',
  'a free-text case reference is refused by anonymize_person'
);

-- A2 godkjenner fra SIN egen sesjon.
select set_config(
  'request.jwt.claim.sub', '29000000-0000-0000-0000-000000000002', true
);
select lives_ok(
  $$insert into public.person_anonymization_approvals
      (target_profile_id, approver_profile_id, case_reference)
    values
      ('19000000-0000-0000-0000-000000000004',
       '19000000-0000-0000-0000-000000000002', 'NGF-2026-1')$$,
  'the second administrator records their approval from their own session'
);

reset role;

-- ---------------------------------------------------------------------------
-- SIK-02 + SIV-04: meldinger, status_reason og attestanter skrubbes.
-- ---------------------------------------------------------------------------

insert into public.course_templates (id, code, title, level)
values ('39000000-0000-0000-0000-000000000001', 'ATT1', 'Attestkurs', 1);

insert into public.course_runs
  (id, template_id, title, start_year, starts_on, ends_on, status)
values (
  '49000000-0000-0000-0000-000000000001',
  '39000000-0000-0000-0000-000000000001',
  'Attestkurs 2026', 2026, date '2026-01-10', date '2026-12-10', 'active'
);

insert into public.enrollments (id, course_run_id, profile_id, status, status_reason)
values (
  '59000000-0000-0000-0000-000000000001',
  '49000000-0000-0000-0000-000000000001',
  '19000000-0000-0000-0000-000000000004',
  'active',
  'Fikk utsettelse etter samtale om sykdom i familien'
);

insert into public.messages
  (course_run_id, enrollment_id, sender_profile_id, recipient_profile_id, body)
values (
  '49000000-0000-0000-0000-000000000001',
  '59000000-0000-0000-0000-000000000001',
  '19000000-0000-0000-0000-000000000004',
  '19000000-0000-0000-0000-000000000003',
  'Hei, jeg rekker ikke innleveringen fordi mor er syk.'
);

-- Løpet bygges som draft; publiserte løp er immutable via trigger.
insert into public.learning_paths
  (id, course_run_id, title, status, created_by)
values (
  '69000000-0000-0000-0000-000000000001',
  '49000000-0000-0000-0000-000000000001',
  'Attestløp', 'draft', '19000000-0000-0000-0000-000000000001'
);

insert into public.modules (id, learning_path_id, title, sort_order)
values (
  '79000000-0000-0000-0000-000000000001',
  '69000000-0000-0000-0000-000000000001', 'Praksis', 1
);

insert into public.activities
  (id, learning_path_id, module_id, title, activity_type, completion_mode,
   required, weight, sort_order)
values (
  '89000000-0000-0000-0000-000000000001',
  '69000000-0000-0000-0000-000000000001',
  '79000000-0000-0000-0000-000000000001',
  'Praksistimer', 'practice', 'practice_approved', true, 1, 1
);

update public.learning_paths
set status = 'published',
    published_by = '19000000-0000-0000-0000-000000000001',
    published_at = now()
where id = '69000000-0000-0000-0000-000000000001';

insert into public.practice_entries
  (id, enrollment_id, course_run_id, learning_path_id, activity_id,
   occurred_on, minutes, category, description, idempotency_key, created_by)
values (
  '99000000-0000-0000-0000-000000000001',
  '59000000-0000-0000-0000-000000000001',
  '49000000-0000-0000-0000-000000000001',
  '69000000-0000-0000-0000-000000000001',
  '89000000-0000-0000-0000-000000000001',
  current_date - 5, 120, 'delivery', 'Trente J13-gruppa',
  gen_random_uuid(), '19000000-0000-0000-0000-000000000004'
);

insert into public.practice_attestors
  (practice_entry_id, enrollment_id, course_run_id, full_name, mobile, email,
   created_by)
values (
  '99000000-0000-0000-0000-000000000001',
  '59000000-0000-0000-0000-000000000001',
  '49000000-0000-0000-0000-000000000001',
  'Kari Attestant', '+4791234567', 'kari@klubben.invalid',
  '19000000-0000-0000-0000-000000000004'
);

-- Databasen håndhever de samme feltreglene som appen.
select throws_ok(
  $$insert into public.practice_attestors
      (practice_entry_id, enrollment_id, course_run_id, full_name, mobile,
       email, created_by)
    values (
      '99000000-0000-0000-0000-000000000001',
      '59000000-0000-0000-0000-000000000001',
      '49000000-0000-0000-0000-000000000001',
      'Ugyldig Epost', '+4791234568', 'ikke-en-epost',
      '19000000-0000-0000-0000-000000000004')$$,
  '23514',
  null,
  'an invalid email is rejected by a check constraint'
);
select throws_ok(
  $$insert into public.practice_attestors
      (practice_entry_id, enrollment_id, course_run_id, full_name, mobile,
       email, created_by)
    values (
      '99000000-0000-0000-0000-000000000001',
      '59000000-0000-0000-0000-000000000001',
      '49000000-0000-0000-0000-000000000001',
      'Ugyldig Mobil', '12ab', 'ok@klubben.invalid',
      '19000000-0000-0000-0000-000000000004')$$,
  '23514',
  null,
  'an invalid mobile number is rejected by a check constraint'
);

select is(
  (select count(*)::int from public.practice_attestors
    where enrollment_id = '59000000-0000-0000-0000-000000000001'),
  1,
  'the attestor exists before anonymization'
);

-- A1 utfører, A2 har godkjent fra egen sesjon.
set local role authenticated;
select set_config(
  'request.jwt.claim.sub', '29000000-0000-0000-0000-000000000001', true
);

select lives_ok(
  $$select public.anonymize_person(
      '19000000-0000-0000-0000-000000000004',
      'NGF-2026-1',
      '19000000-0000-0000-0000-000000000002')$$,
  'anonymization succeeds with a session-bound approval from another admin'
);

reset role;

select is(
  (select count(*)::int from public.practice_attestors
    where enrollment_id = '59000000-0000-0000-0000-000000000001'),
  0,
  'SIV-04: attestor data is removed by anonymization'
);

select is(
  (select count(*)::int from public.messages
    where sender_profile_id = '19000000-0000-0000-0000-000000000004'
      and body like '%mor er syk%'),
  0,
  'SIK-02: no message retains the original body after anonymization'
);

select is(
  (select count(*)::int from public.enrollments
    where profile_id = '19000000-0000-0000-0000-000000000004'
      and status_reason like '%sykdom%'),
  0,
  'SIK-02: status_reason is no longer in clear text'
);

-- Godkjenningen er brukt opp og kan ikke gjenbrukes.
select is(
  (select count(*)::int from public.person_anonymization_approvals
    where target_profile_id = '19000000-0000-0000-0000-000000000004'
      and consumed_at is null),
  0,
  'the approval is consumed and cannot be replayed'
);

-- ---------------------------------------------------------------------------
-- Låst vurderingsgrunnlag: attestantene kan ikke byttes etter innsending.
-- ---------------------------------------------------------------------------

insert into public.practice_entries
  (id, enrollment_id, course_run_id, learning_path_id, activity_id,
   occurred_on, minutes, category, description, idempotency_key, created_by)
values (
  '99000000-0000-0000-0000-000000000002',
  '59000000-0000-0000-0000-000000000001',
  '49000000-0000-0000-0000-000000000001',
  '69000000-0000-0000-0000-000000000001',
  '89000000-0000-0000-0000-000000000001',
  current_date - 3, 90, 'delivery', 'Låst økt',
  gen_random_uuid(), '19000000-0000-0000-0000-000000000005'
);

insert into public.practice_submissions
  (enrollment_id, course_run_id, learning_path_id, activity_id, version_number,
   status, included_entry_ids, total_minutes, planning_minutes,
   delivery_minutes, submitted_by, approval_mode)
values (
  '59000000-0000-0000-0000-000000000001',
  '49000000-0000-0000-0000-000000000001',
  '69000000-0000-0000-0000-000000000001',
  '89000000-0000-0000-0000-000000000001',
  1, 'submitted', array['99000000-0000-0000-0000-000000000002'::uuid],
  90, 0, 90, '19000000-0000-0000-0000-000000000005', 'manual_review'
);

select ok(
  private.practice_entry_is_locked('99000000-0000-0000-0000-000000000002'),
  'an entry inside a submitted practice submission is locked'
);
select ok(
  not private.practice_entry_is_locked('99000000-0000-0000-0000-000000000001'),
  'an entry outside any submission stays editable'
);

-- ---------------------------------------------------------------------------
-- SIK-02/SIV-04 gjennom en merge-kjede R -> Q -> P, ikke bare én profil.
-- ---------------------------------------------------------------------------

insert into auth.users (id, email, email_confirmed_at)
values ('2b000000-0000-0000-0000-000000000001', 'chain-src@example.invalid', now());

insert into public.profiles (id, display_name, normalized_email)
values ('1b000000-0000-0000-0000-000000000001', 'Kjede Kilde', 'chain-src@example.invalid');

insert into public.enrollments
  (id, course_run_id, profile_id, status, status_reason)
values (
  '59000000-0000-0000-0000-000000000002',
  '49000000-0000-0000-0000-000000000001',
  '1b000000-0000-0000-0000-000000000001',
  'withdrawn',
  'Trakk seg etter samtale om økonomi'
);

-- Meldingen er MOTTATT av kildeprofilen, ikke sendt — begge retninger må dekkes.
insert into public.messages
  (course_run_id, enrollment_id, sender_profile_id, recipient_profile_id, body)
values (
  '49000000-0000-0000-0000-000000000001',
  '59000000-0000-0000-0000-000000000002',
  '19000000-0000-0000-0000-000000000003',
  '1b000000-0000-0000-0000-000000000001',
  'Hei, jeg har notert at du trakk deg av økonomiske grunner.'
);

insert into public.practice_entries
  (id, enrollment_id, course_run_id, learning_path_id, activity_id,
   occurred_on, minutes, category, description, idempotency_key, created_by)
values (
  '99000000-0000-0000-0000-000000000003',
  '59000000-0000-0000-0000-000000000002',
  '49000000-0000-0000-0000-000000000001',
  '69000000-0000-0000-0000-000000000001',
  '89000000-0000-0000-0000-000000000001',
  current_date - 20, 60, 'delivery', 'Kildeprofilens økt',
  gen_random_uuid(), '1b000000-0000-0000-0000-000000000001'
);

insert into public.practice_attestors
  (practice_entry_id, enrollment_id, course_run_id, full_name, mobile, email,
   created_by)
values (
  '99000000-0000-0000-0000-000000000003',
  '59000000-0000-0000-0000-000000000002',
  '49000000-0000-0000-0000-000000000001',
  'Kjede Attestant', '+4790000001', 'kjede@klubben.invalid',
  '1b000000-0000-0000-0000-000000000001'
);

-- Slå kilden inn i student 2, og anonymiser deretter student 2.
insert into public.person_merges
  (source_profile_id, target_profile_id, reason, actor_profile_id,
   source_snapshot, affected)
values (
  '1b000000-0000-0000-0000-000000000001',
  '19000000-0000-0000-0000-000000000005',
  'Duplikat', '19000000-0000-0000-0000-000000000001',
  jsonb_build_object('id', '1b000000-0000-0000-0000-000000000001'),
  '[]'::jsonb
);

insert into public.person_anonymization_approvals
  (target_profile_id, approver_profile_id, case_reference)
values (
  '19000000-0000-0000-0000-000000000005',
  '19000000-0000-0000-0000-000000000002',
  'NGF-2026-9'
);

set local role authenticated;
select set_config(
  'request.jwt.claim.sub', '29000000-0000-0000-0000-000000000001', true
);
select lives_ok(
  $$select public.anonymize_person(
      '19000000-0000-0000-0000-000000000005',
      'NGF-2026-9',
      '19000000-0000-0000-0000-000000000002')$$,
  'anonymizing the chain target succeeds'
);
reset role;

select is(
  (select count(*)::int from public.practice_attestors
    where enrollment_id = '59000000-0000-0000-0000-000000000002'),
  0,
  'SIV-04: attestor data on a MERGED-IN profile is removed too'
);

select is(
  (select count(*)::int from public.messages
    where recipient_profile_id = '1b000000-0000-0000-0000-000000000001'
      and body like '%økonomiske grunner%'),
  0,
  'SIK-02: a RECEIVED message in the chain is scrubbed as well'
);

select is(
  (select count(*)::int from public.enrollments
    where profile_id = '1b000000-0000-0000-0000-000000000001'
      and status_reason like '%økonomi%'),
  0,
  'SIK-02: status_reason on the withdrawn chain enrollment is scrubbed'
);

select finish();

rollback;
