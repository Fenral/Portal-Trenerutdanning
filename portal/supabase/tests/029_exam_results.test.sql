begin;

select plan(11);

select has_table('public', 'exam_results', 'exam_results exists');
select ok(
  not has_table_privilege('authenticated', 'public.exam_results', 'INSERT'),
  'results are only written through record_exam_result'
);

-- Lærer L (kurs A), lærer M (kurs B), student S (kurs A), administrator A.
insert into auth.users (id, email, email_confirmed_at)
values
  ('29000000-0000-0000-0000-000000000001', 'eksamen-l@example.invalid', now()),
  ('29000000-0000-0000-0000-000000000002', 'eksamen-m@example.invalid', now()),
  ('29000000-0000-0000-0000-000000000003', 'eksamen-s@example.invalid', now()),
  ('29000000-0000-0000-0000-000000000004', 'eksamen-a@example.invalid', now());

insert into public.profiles (id, display_name, normalized_email)
values
  ('19000000-0000-0000-0000-000000000001', 'Eksamen Lærer L', 'eksamen-l@example.invalid'),
  ('19000000-0000-0000-0000-000000000002', 'Eksamen Lærer M', 'eksamen-m@example.invalid'),
  ('19000000-0000-0000-0000-000000000003', 'Eksamen Student S', 'eksamen-s@example.invalid'),
  ('19000000-0000-0000-0000-000000000004', 'Eksamen Admin A', 'eksamen-a@example.invalid');

insert into public.user_accounts (user_id, profile_id, normalized_email)
values
  ('29000000-0000-0000-0000-000000000001', '19000000-0000-0000-0000-000000000001', 'eksamen-l@example.invalid'),
  ('29000000-0000-0000-0000-000000000002', '19000000-0000-0000-0000-000000000002', 'eksamen-m@example.invalid'),
  ('29000000-0000-0000-0000-000000000003', '19000000-0000-0000-0000-000000000003', 'eksamen-s@example.invalid'),
  ('29000000-0000-0000-0000-000000000004', '19000000-0000-0000-0000-000000000004', 'eksamen-a@example.invalid');

insert into public.course_templates (id, code, title, level)
values ('39000000-0000-0000-0000-000000000001', 'EKSAMEN_T3', 'Eksamentest', 3);

insert into public.course_runs (id, template_id, title, start_year, starts_on, ends_on, status)
values
  ('49000000-0000-0000-0000-000000000001', '39000000-0000-0000-0000-000000000001', 'Eksamen A', 2027, '2027-02-01', '2028-10-31', 'active'),
  ('49000000-0000-0000-0000-000000000002', '39000000-0000-0000-0000-000000000001', 'Eksamen B', 2027, '2027-02-01', '2028-10-31', 'active');

insert into public.role_assignments (profile_id, role, course_run_id, granted_by)
values
  ('19000000-0000-0000-0000-000000000001', 'course_teacher', '49000000-0000-0000-0000-000000000001', '19000000-0000-0000-0000-000000000001'),
  ('19000000-0000-0000-0000-000000000002', 'course_teacher', '49000000-0000-0000-0000-000000000002', '19000000-0000-0000-0000-000000000001');

insert into public.role_assignments (profile_id, role, granted_by)
values ('19000000-0000-0000-0000-000000000004', 'administrator', '19000000-0000-0000-0000-000000000004');

insert into public.enrollments (id, course_run_id, profile_id, status)
values ('59000000-0000-0000-0000-000000000001', '49000000-0000-0000-0000-000000000001', '19000000-0000-0000-0000-000000000003', 'active');

insert into public.learning_paths (id, course_run_id, title, created_by)
values ('69000000-0000-0000-0000-000000000001', '49000000-0000-0000-0000-000000000001', 'Eksamensløp', '19000000-0000-0000-0000-000000000001');

insert into public.modules (id, learning_path_id, title, sort_order)
values
  ('79000000-0000-0000-0000-000000000001', '69000000-0000-0000-0000-000000000001', 'Eksamen', 1),
  ('79000000-0000-0000-0000-000000000002', '69000000-0000-0000-0000-000000000001', 'Arbeidskrav', 2);

insert into public.activities (
  id, learning_path_id, module_id, title, activity_type, completion_mode,
  required, weight, sort_order
)
values
  ('89000000-0000-0000-0000-000000000001', '69000000-0000-0000-0000-000000000001',
   '79000000-0000-0000-0000-000000000001', 'Demonstration Ability Test (DAT)',
   'assignment', 'submission_approved', true, 1, 1),
  ('89000000-0000-0000-0000-000000000002', '69000000-0000-0000-0000-000000000001',
   '79000000-0000-0000-0000-000000000002', 'Vanlig innlevering',
   'assignment', 'submission_approved', true, 1, 1);

insert into public.assignment_definitions (activity_id, default_deadline, instructions, created_by)
values
  ('89000000-0000-0000-0000-000000000001', '2028-10-01', 'DAT på samling.', '19000000-0000-0000-0000-000000000001'),
  ('89000000-0000-0000-0000-000000000002', '2028-10-01', 'Last opp.', '19000000-0000-0000-0000-000000000001');

update public.learning_paths
set status = 'published', published_by = '19000000-0000-0000-0000-000000000001', published_at = now()
where id = '69000000-0000-0000-0000-000000000001';

set local role authenticated;

-- Lærer på et annet kurs får ikke registrere.
select set_config('request.jwt.claim.sub', '29000000-0000-0000-0000-000000000002', true);
select throws_ok(
  $$select public.record_exam_result('59000000-0000-0000-0000-000000000001',
      '89000000-0000-0000-0000-000000000001', true, null)$$,
  '42501', null, 'teacher on another course cannot record'
);

select set_config('request.jwt.claim.sub', '29000000-0000-0000-0000-000000000001', true);
select throws_ok(
  $$select public.record_exam_result('59000000-0000-0000-0000-000000000001',
      '89000000-0000-0000-0000-000000000001', true, null)$$,
  '42501', 'ASSESSMENT_REQUIRES_ADMINISTRATOR',
  'the course teacher sees results but does not record them'
);

select set_config('request.jwt.claim.sub', '29000000-0000-0000-0000-000000000004', true);
select throws_ok(
  $$select public.record_exam_result('59000000-0000-0000-0000-000000000001',
      '89000000-0000-0000-0000-000000000002', true, null)$$,
  '22023', 'EXAM_RESULT_NOT_AN_EXAM', 'only activities in an Eksamen theme'
);
select throws_ok(
  $$select public.record_exam_result('59000000-0000-0000-0000-000000000001',
      '89000000-0000-0000-0000-000000000001', false, '')$$,
  '22023', 'EXAM_RESULT_COMMENT_REQUIRED', 'not passed needs a reason'
);
select lives_ok(
  $$select public.record_exam_result('59000000-0000-0000-0000-000000000001',
      '89000000-0000-0000-0000-000000000001', true, null)$$,
  'administrator records a pass'
);

-- Studenten ser eget resultat og får haken.
select set_config('request.jwt.claim.sub', '29000000-0000-0000-0000-000000000003', true);
select is(
  (select count(*)::integer from public.exam_results),
  1,
  'student sees own result'
);
select is(
  (select count(*)::integer from public.activity_completions
   where activity_id = '89000000-0000-0000-0000-000000000001'),
  1,
  'pass gives the completion'
);
select throws_ok(
  $$select public.get_course_exam_overview('49000000-0000-0000-0000-000000000001')$$,
  '42501', null, 'students cannot read the course overview'
);

select set_config('request.jwt.claim.sub', '29000000-0000-0000-0000-000000000001', true);
select is(
  (public.get_course_exam_overview('49000000-0000-0000-0000-000000000001')
     -> 'students' -> 0 -> 'exams' -> 0 ->> 'completed'),
  'true',
  'overview shows the pass'
);

select * from finish();
rollback;
