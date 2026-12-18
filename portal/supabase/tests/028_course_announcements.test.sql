begin;

select plan(11);

select has_table('public', 'course_announcements', 'course_announcements exists');
select ok(
  not has_table_privilege('anon', 'public.course_announcements', 'SELECT'),
  'anonymous callers cannot read the board'
);

-- Lærer A (kurs A), lærer B (kurs B), student S (kurs A), student U (kurs B).
insert into auth.users (id, email, email_confirmed_at)
values
  ('28000000-0000-0000-0000-000000000001', 'tavle-a@example.invalid', now()),
  ('28000000-0000-0000-0000-000000000002', 'tavle-b@example.invalid', now()),
  ('28000000-0000-0000-0000-000000000003', 'tavle-s@example.invalid', now()),
  ('28000000-0000-0000-0000-000000000004', 'tavle-u@example.invalid', now());

insert into public.profiles (id, display_name, normalized_email)
values
  ('18000000-0000-0000-0000-000000000001', 'Tavle Lærer A', 'tavle-a@example.invalid'),
  ('18000000-0000-0000-0000-000000000002', 'Tavle Lærer B', 'tavle-b@example.invalid'),
  ('18000000-0000-0000-0000-000000000003', 'Tavle Student S', 'tavle-s@example.invalid'),
  ('18000000-0000-0000-0000-000000000004', 'Tavle Student U', 'tavle-u@example.invalid');

insert into public.user_accounts (user_id, profile_id, normalized_email)
values
  ('28000000-0000-0000-0000-000000000001', '18000000-0000-0000-0000-000000000001', 'tavle-a@example.invalid'),
  ('28000000-0000-0000-0000-000000000002', '18000000-0000-0000-0000-000000000002', 'tavle-b@example.invalid'),
  ('28000000-0000-0000-0000-000000000003', '18000000-0000-0000-0000-000000000003', 'tavle-s@example.invalid'),
  ('28000000-0000-0000-0000-000000000004', '18000000-0000-0000-0000-000000000004', 'tavle-u@example.invalid');

insert into public.course_templates (id, code, title, level)
values ('38000000-0000-0000-0000-000000000001', 'TAVLE_T1', 'Tavletest', 1);

insert into public.course_runs (id, template_id, title, start_year, starts_on, ends_on, status)
values
  ('48000000-0000-0000-0000-000000000001', '38000000-0000-0000-0000-000000000001', 'Tavle A', 2027, '2027-02-01', '2027-10-31', 'active'),
  ('48000000-0000-0000-0000-000000000002', '38000000-0000-0000-0000-000000000001', 'Tavle B', 2027, '2027-02-01', '2027-10-31', 'active');

insert into public.role_assignments (profile_id, role, course_run_id, granted_by)
values
  ('18000000-0000-0000-0000-000000000001', 'course_teacher', '48000000-0000-0000-0000-000000000001', '18000000-0000-0000-0000-000000000001'),
  ('18000000-0000-0000-0000-000000000002', 'course_teacher', '48000000-0000-0000-0000-000000000002', '18000000-0000-0000-0000-000000000001');

insert into public.enrollments (course_run_id, profile_id, status)
values
  ('48000000-0000-0000-0000-000000000001', '18000000-0000-0000-0000-000000000003', 'active'),
  ('48000000-0000-0000-0000-000000000002', '18000000-0000-0000-0000-000000000004', 'active');

set local role authenticated;

-- Lærer A skriver på eget kurs.
select set_config('request.jwt.claim.sub', '28000000-0000-0000-0000-000000000001', true);
select lives_ok(
  $$insert into public.course_announcements
      (id, course_run_id, author_profile_id, author_name, title, body, pinned)
    values ('58000000-0000-0000-0000-000000000001',
      '48000000-0000-0000-0000-000000000001',
      '18000000-0000-0000-0000-000000000001', 'Tavle Lærer A',
      'Samling 2 flyttes', 'Oppmøte kl. 09.', true)$$,
  'teacher posts on own course'
);
select throws_ok(
  $$insert into public.course_announcements
      (course_run_id, author_profile_id, author_name, title)
    values ('48000000-0000-0000-0000-000000000002',
      '18000000-0000-0000-0000-000000000001', 'Tavle Lærer A', 'Feil kurs')$$,
  '42501',
  null,
  'teacher cannot post on another course'
);
select throws_ok(
  $$insert into public.course_announcements
      (course_run_id, author_profile_id, author_name, title, link_url)
    values ('48000000-0000-0000-0000-000000000001',
      '18000000-0000-0000-0000-000000000001', 'Tavle Lærer A', 'Lenke',
      'javascript:alert(1)')$$,
  '23514',
  null,
  'links must be https'
);
select throws_ok(
  $$insert into public.course_announcements
      (course_run_id, author_profile_id, author_name, title, pinned)
    values ('48000000-0000-0000-0000-000000000001',
      '18000000-0000-0000-0000-000000000001', 'Tavle Lærer A', 'To festet', true)$$,
  '23505',
  null,
  'only one pinned announcement per course'
);

-- Student S leser eget kurs, kan ikke skrive.
select set_config('request.jwt.claim.sub', '28000000-0000-0000-0000-000000000003', true);
select is(
  (select count(*)::integer from public.course_announcements),
  1,
  'student reads the board of own course'
);
select throws_ok(
  $$insert into public.course_announcements
      (course_run_id, author_profile_id, author_name, title)
    values ('48000000-0000-0000-0000-000000000001',
      '18000000-0000-0000-0000-000000000003', 'Tavle Student S', 'Hei')$$,
  '42501',
  null,
  'student cannot post'
);
update public.course_announcements set title = 'Endret av student';
select is(
  (select title from public.course_announcements
    where id = '58000000-0000-0000-0000-000000000001'),
  'Samling 2 flyttes',
  'student cannot edit'
);

-- Student U på et annet kurs ser ingenting.
select set_config('request.jwt.claim.sub', '28000000-0000-0000-0000-000000000004', true);
select is(
  (select count(*)::integer from public.course_announcements),
  0,
  'student on another course sees nothing'
);

-- Lærer B kan ikke slette på kurs A.
select set_config('request.jwt.claim.sub', '28000000-0000-0000-0000-000000000002', true);
delete from public.course_announcements;
reset role;
select is(
  (select count(*)::integer from public.course_announcements),
  1,
  'teacher on another course cannot delete'
);

select * from finish();
rollback;
