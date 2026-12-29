-- Mentoren i klubben: hvem som fører hen opp, og hvem som får tak i lenken.

begin;

select plan(21);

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
    'public.answer_practice_as_mentor(text, text, boolean, text)',
    'EXECUTE'
  ) and not has_function_privilege(
    'authenticated', 'public.set_practice_link_token(uuid, text)', 'EXECUTE'
  ),
  'a logged-in user can neither answer as the mentor nor choose the code'
);
select ok(
  not has_function_privilege(
    'authenticated', 'public.create_practice_supervisor_link(uuid, uuid, text, timestamptz)', 'EXECUTE'
  ) and not has_function_privilege(
    'authenticated', 'public.submit_practice(uuid, uuid)', 'EXECUTE'
  ),
  'a student can neither make their own link nor submit past the mentor'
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

create function pg_temp.set_mentor(mentor_name text, mentor_email text)
returns void language sql as $$
  select public.set_practice_supervisor(
    '5c000000-0000-0000-0000-000000000001', '8c000000-0000-0000-0000-000000000001',
    mentor_name, mentor_email)
$$;
create function pg_temp.act_as(suffix text) returns void language sql as $$
  select set_config('request.jwt.claim.sub',
    '2c000000-0000-0000-0000-00000000000' || suffix, true)
$$;

-- ---------------------------------------------------------------------------
-- Deltakeren fyller inn en mentor som mangler, men bytter ikke.
-- ---------------------------------------------------------------------------
set local role authenticated;
select pg_temp.act_as('3');
select throws_ok(
  $$select pg_temp.set_mentor('Meg Selv', 'SUP-student1@example.invalid')$$,
  '22023', 'PRACTICE_SUPERVISOR_IS_STUDENT',
  'the student cannot be their own mentor'
);
select throws_ok(
  $$select pg_temp.set_mentor('Kari Mentor', 'kari')$$,
  '22023', 'PRACTICE_SUPERVISOR_EMAIL_INVALID',
  'the address must be valid'
);
select lives_ok(
  $$select pg_temp.set_mentor('  Kari   Mentor ', 'Kari@Klubb.invalid')$$,
  'the student can add a missing mentor'
);
select throws_ok(
  $$select pg_temp.set_mentor('En Venn', 'venn@klubb.invalid')$$,
  '42501', 'PRACTICE_SUPERVISOR_LOCKED',
  'the student cannot replace the mentor who approves'
);
select is(
  public.get_practice_supervisor_status(
    '5c000000-0000-0000-0000-000000000001', '8c000000-0000-0000-0000-000000000001'
  ) -> 'mentor',
  '{"email": "kari@klubb.invalid", "clubName": null, "fullName": "Kari Mentor", "addedByStudent": true}'::jsonb,
  'the status shows the mentor, and that the student added them'
);

-- Den andre deltakeren har ikke tilgang.
select pg_temp.act_as('4');
select throws_ok(
  $$select pg_temp.set_mentor('Kari Mentor', 'kari@klubb.invalid')$$,
  '42501', 'PRACTICE_SUPERVISOR_FORBIDDEN',
  'another student cannot set the mentor'
);
select throws_ok(
  $$select public.get_practice_supervisor_status(
      '5c000000-0000-0000-0000-000000000001', '8c000000-0000-0000-0000-000000000001')$$,
  '42501', 'PRACTICE_SUPERVISOR_FORBIDDEN',
  'another student cannot read the status'
);
select throws_ok(
  $$select * from public.get_course_practice_status(
      '4c000000-0000-0000-0000-000000000001')$$,
  '42501', 'PRACTICE_SUPERVISOR_FORBIDDEN',
  'a student cannot read the status of the whole course'
);

-- Kurslæreren retter, og lenken til den forrige slutter å virke.
reset role;
insert into public.practice_supervisor_links (
  enrollment_id, activity_id, token_hash, supervisor_name, supervisor_email,
  submits_practice, created_by, expires_at
)
values (
  '5c000000-0000-0000-0000-000000000001', '8c000000-0000-0000-0000-000000000001',
  repeat('a', 64), 'Kari Mentor', 'kari@klubb.invalid', true,
  '1c000000-0000-0000-0000-000000000003', now() + interval '30 days'
);
set local role authenticated;
select pg_temp.act_as('2');
select is(
  (select status ->> 'signoffPending' from public.get_course_practice_status(
      '4c000000-0000-0000-0000-000000000001')
    where enrollment_id = '5c000000-0000-0000-0000-000000000001'),
  'true',
  'the course teacher sees that the practice is with the mentor'
);
select lives_ok(
  $$select pg_temp.set_mentor('Siri Mentor', 'siri@klubb.invalid')$$,
  'the course teacher can replace the mentor'
);
reset role;

set local role service_role;
select is(
  public.get_practice_supervisor_view(repeat('a', 64)) ->> 'state',
  'revoked',
  'the previous mentor no longer has access'
);
select is(
  public.get_practice_supervisor_view(repeat('c', 64)) ->> 'state',
  'invalid',
  'an unknown code shows nothing'
);
select throws_ok(
  $$select public.answer_practice_as_mentor(
      repeat('a', 64), 'Kari Mentor', true, null)$$,
  '42501', 'PRACTICE_SUPERVISOR_LINK_INVALID',
  'a revoked link cannot approve'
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
