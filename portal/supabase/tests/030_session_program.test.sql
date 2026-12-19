begin;

select plan(10);

select has_table('public', 'session_program_items', 'session_program_items exists');
select has_table('public', 'course_session_notes', 'course_session_notes exists');

-- Lærer A (kurs A), lærer B (kurs B), student S (kurs A), student U (kurs B).
insert into auth.users (id, email, email_confirmed_at)
values
  ('29000000-0000-0000-0000-000000000001', 'program-a@example.invalid', now()),
  ('29000000-0000-0000-0000-000000000002', 'program-b@example.invalid', now()),
  ('29000000-0000-0000-0000-000000000003', 'program-s@example.invalid', now()),
  ('29000000-0000-0000-0000-000000000004', 'program-u@example.invalid', now());

insert into public.profiles (id, display_name, normalized_email)
values
  ('19000000-0000-0000-0000-000000000001', 'Program Lærer A', 'program-a@example.invalid'),
  ('19000000-0000-0000-0000-000000000002', 'Program Lærer B', 'program-b@example.invalid'),
  ('19000000-0000-0000-0000-000000000003', 'Program Student S', 'program-s@example.invalid'),
  ('19000000-0000-0000-0000-000000000004', 'Program Student U', 'program-u@example.invalid');

insert into public.user_accounts (user_id, profile_id, normalized_email)
values
  ('29000000-0000-0000-0000-000000000001', '19000000-0000-0000-0000-000000000001', 'program-a@example.invalid'),
  ('29000000-0000-0000-0000-000000000002', '19000000-0000-0000-0000-000000000002', 'program-b@example.invalid'),
  ('29000000-0000-0000-0000-000000000003', '19000000-0000-0000-0000-000000000003', 'program-s@example.invalid'),
  ('29000000-0000-0000-0000-000000000004', '19000000-0000-0000-0000-000000000004', 'program-u@example.invalid');

insert into public.course_templates (id, code, title, level)
values ('39000000-0000-0000-0000-000000000001', 'PROGRAM_T1', 'Programtest', 1);

insert into public.course_runs (id, template_id, title, start_year, starts_on, ends_on, status)
values
  ('49000000-0000-0000-0000-000000000001', '39000000-0000-0000-0000-000000000001', 'Program A', 2027, '2027-02-01', '2027-10-31', 'active'),
  ('49000000-0000-0000-0000-000000000002', '39000000-0000-0000-0000-000000000001', 'Program B', 2027, '2027-02-01', '2027-10-31', 'active');

insert into public.course_sessions (id, course_run_id, title, starts_at, ends_at, sort_order)
values
  ('59000000-0000-0000-0000-000000000001', '49000000-0000-0000-0000-000000000001', 'Samling A', '2027-03-01 08:00+00', '2027-03-01 15:00+00', 1),
  ('59000000-0000-0000-0000-000000000002', '49000000-0000-0000-0000-000000000002', 'Samling B', '2027-03-01 08:00+00', '2027-03-01 15:00+00', 1);

insert into public.role_assignments (profile_id, role, course_run_id, granted_by)
values
  ('19000000-0000-0000-0000-000000000001', 'course_teacher', '49000000-0000-0000-0000-000000000001', '19000000-0000-0000-0000-000000000001'),
  ('19000000-0000-0000-0000-000000000002', 'course_teacher', '49000000-0000-0000-0000-000000000002', '19000000-0000-0000-0000-000000000001');

insert into public.enrollments (course_run_id, profile_id, status)
values
  ('49000000-0000-0000-0000-000000000001', '19000000-0000-0000-0000-000000000003', 'active'),
  ('49000000-0000-0000-0000-000000000002', '19000000-0000-0000-0000-000000000004', 'active');

set local role authenticated;

-- Lærer A skriver program og fritekst på egen samling.
select set_config('request.jwt.claim.sub', '29000000-0000-0000-0000-000000000001', true);
select lives_ok(
  $$insert into public.session_program_items
      (id, course_session_id, day, start_time, end_time, title, link_url)
    values ('69000000-0000-0000-0000-000000000001',
      '59000000-0000-0000-0000-000000000001', '2027-03-01', '09:00', '10:00',
      'Velkommen', 'https://trenerloypa.vercel.app/')$$,
  'a course teacher adds a program item to own session'
);
select lives_ok(
  $$insert into public.course_session_notes (course_session_id, body)
    values ('59000000-0000-0000-0000-000000000001', 'Ta med køller')$$,
  'a course teacher writes the session note'
);
select throws_ok(
  $$insert into public.session_program_items
      (course_session_id, day, start_time, title)
    values ('59000000-0000-0000-0000-000000000002', '2027-03-01', '09:00', 'Fremmed')$$,
  '42501',
  null,
  'a teacher cannot add to another course''s session'
);
select throws_ok(
  $$insert into public.session_program_items
      (course_session_id, day, start_time, title, link_url)
    values ('59000000-0000-0000-0000-000000000001', '2027-03-01', '11:00', 'Usikker', 'http://example.com')$$,
  '23514',
  null,
  'program links must be https'
);

-- Student S leser, men kan ikke skrive.
select set_config('request.jwt.claim.sub', '29000000-0000-0000-0000-000000000003', true);
select is(
  (select count(*)::int from public.session_program_items),
  1,
  'an enrolled student reads the program'
);
select is(
  (select body from public.course_session_notes),
  'Ta med køller',
  'an enrolled student reads the session note'
);
select throws_ok(
  $$insert into public.session_program_items
      (course_session_id, day, start_time, title)
    values ('59000000-0000-0000-0000-000000000001', '2027-03-01', '12:00', 'Student')$$,
  '42501',
  null,
  'a student cannot write the program'
);

-- Student U på et annet kurs ser ingenting.
select set_config('request.jwt.claim.sub', '29000000-0000-0000-0000-000000000004', true);
select is(
  (select count(*)::int from public.session_program_items),
  0,
  'a student on another course sees no program'
);

select * from finish();
rollback;
