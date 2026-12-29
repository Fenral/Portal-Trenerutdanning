-- Punkt 12: Ungdomsdriven fra egen påmeldingsliste, oppmøte og faktura.
begin;

select plan(15);

insert into auth.users (id, email, email_confirmed_at) values
  ('2f000000-0000-0000-0000-000000000001', 'yd-admin@example.invalid', now()),
  ('2f000000-0000-0000-0000-000000000002', 'yd-ola@example.invalid', now()),
  ('2f000000-0000-0000-0000-000000000003', 'yd-kari@example.invalid', now());
insert into public.profiles (id, display_name, normalized_email) values
  ('1f000000-0000-0000-0000-000000000001', 'YD Admin', 'yd-admin@example.invalid'),
  ('1f000000-0000-0000-0000-000000000002', 'YD Ola', 'yd-ola@example.invalid'),
  ('1f000000-0000-0000-0000-000000000003', 'YD Kari', 'yd-kari@example.invalid');
insert into public.user_accounts (user_id, profile_id, normalized_email, is_active)
select id, ('1' || substr(id::text, 2))::uuid, email, true
from auth.users where id::text like '2f000000%';
insert into public.role_assignments (profile_id, role, granted_by) values
  ('1f000000-0000-0000-0000-000000000001', 'administrator', '1f000000-0000-0000-0000-000000000001');
insert into public.course_templates (id, code, title, level) values
  ('3f000000-0000-0000-0000-000000000001', 'YD1', 'Ungdomskurs', 1);
insert into public.course_runs (id, template_id, title, start_year, starts_on, ends_on, status) values
  ('4f000000-0000-0000-0000-000000000001', '3f000000-0000-0000-0000-000000000001',
   'Ungdomskurs 2031', 2031, date '2031-04-10', date '2031-10-10', 'active');
insert into public.course_sessions (id, course_run_id, title, starts_at, ends_at, sort_order, session_type, is_required) values
  ('5f000000-0000-0000-0000-000000000001', '4f000000-0000-0000-0000-000000000001', 'Samling 1', '2031-04-10 09:00+02', '2031-04-12 16:00+02', 1, 'regular', true),
  ('5f000000-0000-0000-0000-000000000002', '4f000000-0000-0000-0000-000000000001', 'Ungdomsdriven', '2031-07-01 09:00+02', '2031-07-03 16:00+02', 2, 'youth_drive', false);
insert into public.enrollments (id, course_run_id, profile_id, status) values
  ('6f000000-0000-0000-0000-000000000002', '4f000000-0000-0000-0000-000000000001', '1f000000-0000-0000-0000-000000000002', 'active'),
  ('6f000000-0000-0000-0000-000000000003', '4f000000-0000-0000-0000-000000000001', '1f000000-0000-0000-0000-000000000003', 'active');

set local role authenticated;
select set_config('request.jwt.claim.sub', '2f000000-0000-0000-0000-000000000002', true);
select throws_ok(
  $$select * from public.register_youth_drive_list(2031, array['yd-ola@example.invalid'], false, true)$$,
  '42501', 'YOUTH_DRIVE_FORBIDDEN', 'a student cannot register the list'
);
select throws_ok(
  $$select public.record_youth_drive_attendance(2031, '{}', '{}')$$,
  '42501', 'YOUTH_DRIVE_FORBIDDEN', 'a student cannot record attendance'
);
select is(
  (select count(*)::int from public.course_sessions where course_run_id = '4f000000-0000-0000-0000-000000000001'),
  1, 'the student does not see Ungdomsdriven before it is selected'
);

select set_config('request.jwt.claim.sub', '2f000000-0000-0000-0000-000000000001', true);
select throws_ok(
  $$select * from public.register_youth_drive_list(1999, array['x@example.invalid'])$$,
  '22023', 'YOUTH_DRIVE_YEAR_INVALID', 'a year without Ungdomsdriven is refused'
);
select results_eq(
  $$select email, status from public.register_youth_drive_list(
    2031, array[' YD-Ola@example.invalid', 'ukjent@example.invalid', ''])
    order by email$$,
  $$values ('ukjent@example.invalid', 'ikke_funnet'), ('yd-ola@example.invalid', 'ny')$$,
  'the preview matches on e-mail regardless of case'
);
select is(
  (select count(*)::int from public.course_session_selections where course_run_id = '4f000000-0000-0000-0000-000000000001'),
  0, 'the preview writes nothing'
);
select lives_ok(
  $$select * from public.register_youth_drive_list(
    2031, array['yd-ola@example.invalid', 'yd-kari@example.invalid'], false, true)$$,
  'the list is saved'
);
select results_eq(
  $$select email, status from public.register_youth_drive_list(2031, array['yd-ola@example.invalid'], true, true) order by email$$,
  $$values ('yd-kari@example.invalid', 'mangler'), ('yd-ola@example.invalid', 'uendret')$$,
  'a new list shows who is gone'
);
select is(
  (select count(*)::int from public.course_session_selections where course_run_id = '4f000000-0000-0000-0000-000000000001'),
  1, 'the one who is gone is removed when asked for'
);

select set_config('request.jwt.claim.sub', '2f000000-0000-0000-0000-000000000002', true);
select is(
  (select count(*)::int from public.course_sessions where course_run_id = '4f000000-0000-0000-0000-000000000001'),
  2, 'the student sees Ungdomsdriven once it is selected'
);

reset role;
select is(
  private.course_completion_evaluation('6f000000-0000-0000-0000-000000000002') -> 'adminTasks',
  '[]'::jsonb, 'no invoice task while attendance is not recorded'
);
set local role authenticated;
select set_config('request.jwt.claim.sub', '2f000000-0000-0000-0000-000000000001', true);
select is(
  public.record_youth_drive_attendance(2031, '{}', array['6f000000-0000-0000-0000-000000000002', '6f000000-0000-0000-0000-000000000003']::uuid[]),
  1, 'only participants who selected it are recorded'
);
select is(
  (select status from public.completion_admin_tasks where enrollment_id = '6f000000-0000-0000-0000-000000000002'),
  'pending', 'absence creates the invoice task'
);
select results_eq(
  $$select email, status from public.register_youth_drive_list(2031, array[]::text[], true, true)$$,
  $$select null::text, null::text where false$$,
  'a participant with recorded attendance is kept'
);
select public.record_youth_drive_attendance(2031, array['6f000000-0000-0000-0000-000000000002']::uuid[], '{}');
select is(
  (select count(*)::int from public.completion_admin_tasks where enrollment_id = '6f000000-0000-0000-0000-000000000002'),
  0, 'the task disappears when the absence is corrected'
);

select * from finish();
rollback;
