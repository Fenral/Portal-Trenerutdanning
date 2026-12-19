-- Veileder i klubben bekrefter praksis via lenke uten innlogging.

begin;

select plan(26);

select has_table('public', 'practice_supervisor_links', 'practice_supervisor_links exists');
select has_table(
  'public', 'practice_supervisor_confirmations',
  'practice_supervisor_confirmations exists'
);

select ok(
  not has_table_privilege('anon', 'public.practice_supervisor_links', 'SELECT')
  and not has_table_privilege('authenticated', 'public.practice_supervisor_links', 'SELECT'),
  'nobody but the service role can read supervisor links'
);
select ok(
  not has_table_privilege('anon', 'public.practice_supervisor_confirmations', 'INSERT')
  and not has_table_privilege('authenticated', 'public.practice_supervisor_confirmations', 'INSERT'),
  'nobody but the service role can write confirmations directly'
);
select ok(
  not has_function_privilege('anon', 'public.get_practice_supervisor_view(text)', 'EXECUTE')
  and not has_function_privilege('authenticated', 'public.get_practice_supervisor_view(text)', 'EXECUTE'),
  'the public view is only reachable through the server'
);
select ok(
  not has_function_privilege(
    'authenticated',
    'public.confirm_practice_as_supervisor(text, text, boolean, boolean, uuid, text)',
    'EXECUTE'
  ),
  'a logged-in user cannot confirm as supervisor'
);
select ok(
  not has_function_privilege(
    'anon', 'public.create_practice_supervisor_link(uuid, uuid, text, timestamptz)', 'EXECUTE'
  ),
  'anonymous callers cannot create links'
);

-- Testdata: administrator A, kurslærer T på kurset, deltaker S1 (med praksis)
-- og deltaker S2 på samme kurs.
insert into auth.users (id, email, email_confirmed_at)
values
  ('2c000000-0000-0000-0000-000000000001', 'sup-admin@example.invalid', now()),
  ('2c000000-0000-0000-0000-000000000002', 'sup-teacher@example.invalid', now()),
  ('2c000000-0000-0000-0000-000000000003', 'sup-student1@example.invalid', now()),
  ('2c000000-0000-0000-0000-000000000004', 'sup-student2@example.invalid', now());

insert into public.profiles (id, display_name, normalized_email, club_name)
values
  ('1c000000-0000-0000-0000-000000000001', 'Sup Admin', 'sup-admin@example.invalid', null),
  ('1c000000-0000-0000-0000-000000000002', 'Sup Laerer', 'sup-teacher@example.invalid', null),
  ('1c000000-0000-0000-0000-000000000003', 'Sup Student 1', 'sup-student1@example.invalid', 'Fana GK'),
  ('1c000000-0000-0000-0000-000000000004', 'Sup Student 2', 'sup-student2@example.invalid', null);

insert into public.user_accounts (user_id, profile_id, normalized_email, is_active)
values
  ('2c000000-0000-0000-0000-000000000001', '1c000000-0000-0000-0000-000000000001', 'sup-admin@example.invalid', true),
  ('2c000000-0000-0000-0000-000000000002', '1c000000-0000-0000-0000-000000000002', 'sup-teacher@example.invalid', true),
  ('2c000000-0000-0000-0000-000000000003', '1c000000-0000-0000-0000-000000000003', 'sup-student1@example.invalid', true),
  ('2c000000-0000-0000-0000-000000000004', '1c000000-0000-0000-0000-000000000004', 'sup-student2@example.invalid', true);

insert into public.course_templates (id, code, title, level)
values ('3c000000-0000-0000-0000-000000000001', 'SUP1', 'Veilederkurs', 1);
insert into public.course_runs
  (id, template_id, title, start_year, starts_on, ends_on, status)
values (
  '4c000000-0000-0000-0000-000000000001',
  '3c000000-0000-0000-0000-000000000001',
  'Veilederkurs 2026', 2026, date '2026-01-10', date '2026-12-10', 'active'
);

insert into public.role_assignments (profile_id, role, course_template_id, course_run_id, granted_by)
values
  ('1c000000-0000-0000-0000-000000000001', 'administrator', null, null, '1c000000-0000-0000-0000-000000000001'),
  ('1c000000-0000-0000-0000-000000000002', 'course_teacher', null, '4c000000-0000-0000-0000-000000000001', '1c000000-0000-0000-0000-000000000001');

insert into public.enrollments (id, course_run_id, profile_id, status)
values
  ('5c000000-0000-0000-0000-000000000001', '4c000000-0000-0000-0000-000000000001', '1c000000-0000-0000-0000-000000000003', 'active'),
  ('5c000000-0000-0000-0000-000000000002', '4c000000-0000-0000-0000-000000000001', '1c000000-0000-0000-0000-000000000004', 'active');

insert into public.learning_paths (id, course_run_id, title, status, created_by)
values (
  '6c000000-0000-0000-0000-000000000001',
  '4c000000-0000-0000-0000-000000000001',
  'Veilederløp', 'draft', '1c000000-0000-0000-0000-000000000001'
);
insert into public.modules (id, learning_path_id, title, sort_order)
values ('7c000000-0000-0000-0000-000000000001', '6c000000-0000-0000-0000-000000000001', 'Praksis', 1);
insert into public.activities
  (id, learning_path_id, module_id, title, activity_type, completion_mode,
   required, weight, sort_order)
values (
  '8c000000-0000-0000-0000-000000000001',
  '6c000000-0000-0000-0000-000000000001',
  '7c000000-0000-0000-0000-000000000001',
  'Praksis i klubb', 'practice', 'practice_approved', true, 1, 1
);
insert into public.practice_definitions
  (activity_id, required_minutes, max_planning_minutes, approval_mode, created_by)
values (
  '8c000000-0000-0000-0000-000000000001', 2700, 540, 'manual_review',
  '1c000000-0000-0000-0000-000000000001'
);
update public.learning_paths
set status = 'published',
    published_by = '1c000000-0000-0000-0000-000000000001',
    published_at = now()
where id = '6c000000-0000-0000-0000-000000000001';

insert into public.practice_entries
  (id, enrollment_id, course_run_id, learning_path_id, activity_id,
   occurred_on, minutes, category, description, idempotency_key, created_by)
values
  ('9c000000-0000-0000-0000-000000000001',
   '5c000000-0000-0000-0000-000000000001', '4c000000-0000-0000-0000-000000000001',
   '6c000000-0000-0000-0000-000000000001', '8c000000-0000-0000-0000-000000000001',
   current_date - 5, 90, 'delivery', 'Trente J13-gruppa', gen_random_uuid(),
   '1c000000-0000-0000-0000-000000000003'),
  ('9c000000-0000-0000-0000-000000000002',
   '5c000000-0000-0000-0000-000000000002', '4c000000-0000-0000-0000-000000000001',
   '6c000000-0000-0000-0000-000000000001', '8c000000-0000-0000-0000-000000000001',
   current_date - 5, 60, 'delivery', 'Annen deltakers økt', gen_random_uuid(),
   '1c000000-0000-0000-0000-000000000004');

-- ---------------------------------------------------------------------------
-- Deltakeren fører veilederen og lager lenken.
-- ---------------------------------------------------------------------------
set local role authenticated;
select set_config('request.jwt.claim.sub', '2c000000-0000-0000-0000-000000000003', true);

select throws_ok(
  $$select public.create_practice_supervisor_link(
      '5c000000-0000-0000-0000-000000000001', '8c000000-0000-0000-0000-000000000001',
      repeat('a', 64), now() + interval '30 days')$$,
  '22023', 'PRACTICE_SUPERVISOR_MISSING',
  'a link needs a supervisor with an email first'
);

select lives_ok(
  $$select public.set_practice_supervisor(
      '5c000000-0000-0000-0000-000000000001', '8c000000-0000-0000-0000-000000000001',
      '  Kari   Veileder ', 'Kari@Klubb.invalid')$$,
  'the student can register their supervisor'
);

select throws_ok(
  $$select public.create_practice_supervisor_link(
      '5c000000-0000-0000-0000-000000000001', '8c000000-0000-0000-0000-000000000001',
      repeat('a', 64), now() + interval '90 days')$$,
  '22023', 'PRACTICE_SUPERVISOR_EXPIRY_INVALID',
  'a link cannot live longer than 60 days'
);

select lives_ok(
  $$select public.create_practice_supervisor_link(
      '5c000000-0000-0000-0000-000000000001', '8c000000-0000-0000-0000-000000000001',
      repeat('a', 64), now() + interval '30 days')$$,
  'the student can create a link for their own practice'
);

-- Den andre deltakeren kan verken lage lenke til eller lese status for S1.
select set_config('request.jwt.claim.sub', '2c000000-0000-0000-0000-000000000004', true);
select throws_ok(
  $$select public.create_practice_supervisor_link(
      '5c000000-0000-0000-0000-000000000001', '8c000000-0000-0000-0000-000000000001',
      repeat('b', 64), now() + interval '30 days')$$,
  '42501', 'PRACTICE_SUPERVISOR_FORBIDDEN',
  'another student cannot create a link to someone else''s practice'
);
select throws_ok(
  $$select public.get_practice_supervisor_status(
      '5c000000-0000-0000-0000-000000000001', '8c000000-0000-0000-0000-000000000001')$$,
  '42501', 'PRACTICE_SUPERVISOR_FORBIDDEN',
  'another student cannot read the supervisor status'
);

-- Kurslæreren på kurset ser status med åpen lenke.
select set_config('request.jwt.claim.sub', '2c000000-0000-0000-0000-000000000002', true);
select is(
  public.get_practice_supervisor_status(
    '5c000000-0000-0000-0000-000000000001', '8c000000-0000-0000-0000-000000000001'
  ) -> 'activeLink' ->> 'supervisorEmail',
  'kari@klubb.invalid',
  'the course teacher sees the open link, with the normalized email'
);
reset role;

-- ---------------------------------------------------------------------------
-- Den offentlige siden (tjenestenøkkelen).
-- ---------------------------------------------------------------------------
set local role service_role;

select is(
  public.get_practice_supervisor_view(repeat('c', 64)) ->> 'state',
  'invalid',
  'an unknown code shows nothing'
);
select is(
  jsonb_array_length(public.get_practice_supervisor_view(repeat('a', 64)) -> 'entries'),
  1,
  'the view only shows the practice log of the linked enrollment'
);
select ok(
  not (public.get_practice_supervisor_view(repeat('a', 64))::text like '%sup-student1@%'),
  'the view does not expose the student''s email'
);

select throws_ok(
  $$select public.confirm_practice_as_supervisor(
      repeat('a', 64), 'Kari Veileder', true, true,
      '9c000000-0000-0000-0000-000000000002', 'Fin økt')$$,
  '22023', 'PRACTICE_SUPERVISOR_ENTRY_INVALID',
  'the observed session must belong to the linked practice'
);
select throws_ok(
  $$select public.confirm_practice_as_supervisor(
      repeat('a', 64), 'Kari Veileder', false, false, null, null)$$,
  '22023', 'PRACTICE_SUPERVISOR_NOTHING_CONFIRMED',
  'something must be confirmed'
);
select lives_ok(
  $$select public.confirm_practice_as_supervisor(
      repeat('a', 64), 'Kari Veileder', true, true,
      '9c000000-0000-0000-0000-000000000001', 'Fin økt med god struktur')$$,
  'the supervisor confirms the log and the observed session'
);
select is(
  (select confirmed_entry_count from public.practice_supervisor_confirmations
    where enrollment_id = '5c000000-0000-0000-0000-000000000001'),
  1,
  'the confirmation records how many sessions were confirmed'
);
reset role;

-- Deltakeren trekker tilbake lenken: den virker ikke lenger.
set local role authenticated;
select set_config('request.jwt.claim.sub', '2c000000-0000-0000-0000-000000000003', true);
select is(
  public.get_practice_supervisor_status(
    '5c000000-0000-0000-0000-000000000001', '8c000000-0000-0000-0000-000000000001'
  ) -> 'confirmation' ->> 'supervisorName',
  'Kari Veileder',
  'the student sees the confirmation'
);
select is(
  public.revoke_practice_supervisor_link(
    '5c000000-0000-0000-0000-000000000001', '8c000000-0000-0000-0000-000000000001'
  ),
  1,
  'the student can revoke the link'
);
reset role;

set local role service_role;
select is(
  public.get_practice_supervisor_view(repeat('a', 64)) ->> 'state',
  'revoked',
  'a revoked link shows nothing'
);
select throws_ok(
  $$select public.confirm_practice_as_supervisor(
      repeat('a', 64), 'Kari Veileder', true, false, null, null)$$,
  '42501', 'PRACTICE_SUPERVISOR_LINK_INVALID',
  'a revoked link cannot be used to confirm'
);
reset role;

-- Anonymisering skrubber veileder, lenker og bekreftelser (tredjeparts-PII).
update public.profiles
set normalized_email = 'anonymisert-' || id::text || '@anonymisert.invalid'
where id = '1c000000-0000-0000-0000-000000000003';

select is(
  (select count(*)::int from public.practice_supervisor_links
    where enrollment_id = '5c000000-0000-0000-0000-000000000001')
  + (select count(*)::int from public.practice_supervisor_confirmations
    where enrollment_id = '5c000000-0000-0000-0000-000000000001')
  + (select count(*)::int from public.practice_supervisors
    where enrollment_id = '5c000000-0000-0000-0000-000000000001'),
  0,
  'anonymization removes the supervisor, links and confirmations'
);

select finish();

rollback;
