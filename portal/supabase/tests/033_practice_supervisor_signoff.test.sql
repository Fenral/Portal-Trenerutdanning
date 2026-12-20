-- «Send hele praksisen» går til veilederen først, så til kurslæreren.

begin;

select plan(20);

select has_column(
  'public', 'practice_supervisor_links', 'submits_practice',
  'links know whether they send the practice on'
);
select ok(
  not has_function_privilege(
    'anon', 'public.request_practice_signoff(uuid, uuid, text, timestamptz)', 'EXECUTE'
  ),
  'anonymous callers cannot send a practice to the supervisor'
);
select ok(
  not has_function_privilege(
    'authenticated', 'private.create_practice_submission(uuid, uuid)', 'EXECUTE'
  ),
  'nobody can submit on someone else''s behalf through the private function'
);

-- Testdata: administrator A, kurslærer T på kurset, deltaker S1 (med praksis)
-- og deltaker S2 på samme kurs.
insert into auth.users (id, email, email_confirmed_at)
values
  ('2d000000-0000-0000-0000-000000000001', 'sign-admin@example.invalid', now()),
  ('2d000000-0000-0000-0000-000000000002', 'sign-teacher@example.invalid', now()),
  ('2d000000-0000-0000-0000-000000000003', 'sign-student1@example.invalid', now()),
  ('2d000000-0000-0000-0000-000000000004', 'sign-student2@example.invalid', now());

insert into public.profiles (id, display_name, normalized_email, club_name)
values
  ('1d000000-0000-0000-0000-000000000001', 'Sup Admin', 'sign-admin@example.invalid', null),
  ('1d000000-0000-0000-0000-000000000002', 'Sup Laerer', 'sign-teacher@example.invalid', null),
  ('1d000000-0000-0000-0000-000000000003', 'Sup Student 1', 'sign-student1@example.invalid', 'Fana GK'),
  ('1d000000-0000-0000-0000-000000000004', 'Sup Student 2', 'sign-student2@example.invalid', null);

insert into public.user_accounts (user_id, profile_id, normalized_email, is_active)
values
  ('2d000000-0000-0000-0000-000000000001', '1d000000-0000-0000-0000-000000000001', 'sign-admin@example.invalid', true),
  ('2d000000-0000-0000-0000-000000000002', '1d000000-0000-0000-0000-000000000002', 'sign-teacher@example.invalid', true),
  ('2d000000-0000-0000-0000-000000000003', '1d000000-0000-0000-0000-000000000003', 'sign-student1@example.invalid', true),
  ('2d000000-0000-0000-0000-000000000004', '1d000000-0000-0000-0000-000000000004', 'sign-student2@example.invalid', true);

insert into public.course_templates (id, code, title, level)
values ('3d000000-0000-0000-0000-000000000001', 'SIGN1', 'Veilederkurs', 1);
insert into public.course_runs
  (id, template_id, title, start_year, starts_on, ends_on, status)
values (
  '4d000000-0000-0000-0000-000000000001',
  '3d000000-0000-0000-0000-000000000001',
  'Veilederkurs 2026', 2026, date '2026-01-10', date '2026-12-10', 'active'
);

insert into public.role_assignments (profile_id, role, course_template_id, course_run_id, granted_by)
values
  ('1d000000-0000-0000-0000-000000000001', 'administrator', null, null, '1d000000-0000-0000-0000-000000000001'),
  ('1d000000-0000-0000-0000-000000000002', 'course_teacher', null, '4d000000-0000-0000-0000-000000000001', '1d000000-0000-0000-0000-000000000001');

insert into public.enrollments (id, course_run_id, profile_id, status)
values
  ('5d000000-0000-0000-0000-000000000001', '4d000000-0000-0000-0000-000000000001', '1d000000-0000-0000-0000-000000000003', 'active'),
  ('5d000000-0000-0000-0000-000000000002', '4d000000-0000-0000-0000-000000000001', '1d000000-0000-0000-0000-000000000004', 'active');

insert into public.learning_paths (id, course_run_id, title, status, created_by)
values (
  '6d000000-0000-0000-0000-000000000001',
  '4d000000-0000-0000-0000-000000000001',
  'Veilederløp', 'draft', '1d000000-0000-0000-0000-000000000001'
);
insert into public.modules (id, learning_path_id, title, sort_order)
values ('7d000000-0000-0000-0000-000000000001', '6d000000-0000-0000-0000-000000000001', 'Praksis', 1);
insert into public.activities
  (id, learning_path_id, module_id, title, activity_type, completion_mode,
   required, weight, sort_order)
values (
  '8d000000-0000-0000-0000-000000000001',
  '6d000000-0000-0000-0000-000000000001',
  '7d000000-0000-0000-0000-000000000001',
  'Praksis i klubb', 'practice', 'practice_approved', true, 1, 1
);
insert into public.practice_definitions
  (activity_id, required_minutes, max_planning_minutes, approval_mode, created_by)
values (
  '8d000000-0000-0000-0000-000000000001', 60, 0, 'manual_review',
  '1d000000-0000-0000-0000-000000000001'
);
update public.learning_paths
set status = 'published',
    published_by = '1d000000-0000-0000-0000-000000000001',
    published_at = now()
where id = '6d000000-0000-0000-0000-000000000001';

insert into public.practice_entries
  (id, enrollment_id, course_run_id, learning_path_id, activity_id,
   occurred_on, minutes, category, description, idempotency_key, created_by)
values
  ('9d000000-0000-0000-0000-000000000001',
   '5d000000-0000-0000-0000-000000000001', '4d000000-0000-0000-0000-000000000001',
   '6d000000-0000-0000-0000-000000000001', '8d000000-0000-0000-0000-000000000001',
   current_date - 5, 30, 'delivery', 'Trente J13-gruppa', gen_random_uuid(),
   '1d000000-0000-0000-0000-000000000003'),
  ('9d000000-0000-0000-0000-000000000002',
   '5d000000-0000-0000-0000-000000000002', '4d000000-0000-0000-0000-000000000001',
   '6d000000-0000-0000-0000-000000000001', '8d000000-0000-0000-0000-000000000001',
   current_date - 5, 70, 'delivery', 'Annen deltakers økt', gen_random_uuid(),
   '1d000000-0000-0000-0000-000000000004');

-- ---------------------------------------------------------------------------
-- Deltaker S1 (30 av 60 minutter) og S2 (70 av 60 minutter).
-- ---------------------------------------------------------------------------
set local role authenticated;
select set_config('request.jwt.claim.sub', '2d000000-0000-0000-0000-000000000003', true);

select throws_ok(
  $$select public.request_practice_signoff(
      '5d000000-0000-0000-0000-000000000001', '8d000000-0000-0000-0000-000000000001',
      repeat('a', 64), now() + interval '30 days')$$,
  '22023', 'PRACTICE_MINUTES_MISSING:30',
  'the practice cannot be sent before the total is reached'
);
reset role;

insert into public.practice_entries
  (id, enrollment_id, course_run_id, learning_path_id, activity_id,
   occurred_on, minutes, category, description, idempotency_key, created_by)
values
  ('9d000000-0000-0000-0000-000000000003',
   '5d000000-0000-0000-0000-000000000001', '4d000000-0000-0000-0000-000000000001',
   '6d000000-0000-0000-0000-000000000001', '8d000000-0000-0000-0000-000000000001',
   current_date - 2, 40, 'delivery', 'Nybegynnerkurs', gen_random_uuid(),
   '1d000000-0000-0000-0000-000000000003');

set local role authenticated;
select set_config('request.jwt.claim.sub', '2d000000-0000-0000-0000-000000000003', true);

select throws_ok(
  $$select public.request_practice_signoff(
      '5d000000-0000-0000-0000-000000000001', '8d000000-0000-0000-0000-000000000001',
      repeat('a', 64), now() + interval '30 days')$$,
  '22023', 'PRACTICE_SUPERVISOR_MISSING',
  'the practice cannot be sent without a supervisor'
);

select public.set_practice_supervisor(
  '5d000000-0000-0000-0000-000000000001', '8d000000-0000-0000-0000-000000000001',
  'Kari Veileder', 'kari@klubb.invalid'
);

select is(
  public.request_practice_signoff(
    '5d000000-0000-0000-0000-000000000001', '8d000000-0000-0000-0000-000000000001',
    repeat('a', 64), now() + interval '30 days'
  ) ->> 'supervisorEmail',
  'kari@klubb.invalid',
  'the student sends the whole practice to the supervisor'
);

select is(
  public.get_practice_supervisor_status(
    '5d000000-0000-0000-0000-000000000001', '8d000000-0000-0000-0000-000000000001'
  ) ->> 'signoffPending',
  'true',
  'the status shows that the practice waits for the supervisor'
);

-- Den andre deltakeren kan ikke sende S1 sin praksis.
select set_config('request.jwt.claim.sub', '2d000000-0000-0000-0000-000000000004', true);
select throws_ok(
  $$select public.request_practice_signoff(
      '5d000000-0000-0000-0000-000000000001', '8d000000-0000-0000-0000-000000000001',
      repeat('b', 64), now() + interval '30 days')$$,
  '42501', 'PRACTICE_SUPERVISOR_FORBIDDEN',
  'another student cannot send someone else''s practice'
);
reset role;

select throws_ok(
  $$select private.require_practice_log_open(
      '5d000000-0000-0000-0000-000000000001', '8d000000-0000-0000-0000-000000000001')$$,
  '55000', 'PRACTICE_LOG_LOCKED',
  'the log is locked while it waits for the supervisor'
);
select is(
  (select count(*)::int from public.practice_submissions
    where enrollment_id = '5d000000-0000-0000-0000-000000000001'),
  0,
  'nothing reaches the course teacher before the supervisor confirms'
);

-- ---------------------------------------------------------------------------
-- Veilederen bekrefter (tjenestenøkkelen).
-- ---------------------------------------------------------------------------
set local role service_role;

select is(
  public.get_practice_supervisor_view(repeat('a', 64)) ->> 'submitsPractice',
  'true',
  'the supervisor page knows the confirmation sends the practice on'
);
select is(
  public.confirm_practice_as_supervisor(
    repeat('a', 64), 'Kari Veileder', false, true, null, null
  ) ->> 'submitted',
  'false',
  'confirming only the observed session does not send the practice'
);
select is(
  public.confirm_practice_as_supervisor(
    repeat('a', 64), 'Kari Veileder', true, false, null, 'Ser bra ut'
  ) ->> 'submitted',
  'true',
  'confirming the log sends the practice to the course teacher'
);
select is(
  public.confirm_practice_as_supervisor(
    repeat('a', 64), 'Kari Veileder', true, false, null, null
  ) ->> 'submitted',
  'false',
  'confirming again does not send it twice'
);
reset role;

select is(
  (select status::text || ':' || total_minutes || ':' || submitted_by::text
    from public.practice_submissions
    where enrollment_id = '5d000000-0000-0000-0000-000000000001'),
  'submitted:70:1d000000-0000-0000-0000-000000000003',
  'the submission stands on the student with the confirmed totals'
);
select is(
  (select count(*)::int from public.practice_submission_events as event
    join public.practice_submissions as submission on submission.id = event.submission_id
    where submission.enrollment_id = '5d000000-0000-0000-0000-000000000001'
      and event.event_type = 'submitted'),
  1,
  'the submission is recorded once'
);

set local role authenticated;
select set_config('request.jwt.claim.sub', '2d000000-0000-0000-0000-000000000003', true);
select throws_ok(
  $$select public.request_practice_signoff(
      '5d000000-0000-0000-0000-000000000001', '8d000000-0000-0000-0000-000000000001',
      repeat('c', 64), now() + interval '30 days')$$,
  '55000', 'PRACTICE_SUBMISSION_STATE_INVALID',
  'a practice with the course teacher cannot be sent again'
);

-- S2 sender og angrer: loggen åpnes igjen.
select set_config('request.jwt.claim.sub', '2d000000-0000-0000-0000-000000000004', true);
select public.set_practice_supervisor(
  '5d000000-0000-0000-0000-000000000002', '8d000000-0000-0000-0000-000000000001',
  'Ola Veileder', 'ola@klubb.invalid'
);
select public.request_practice_signoff(
  '5d000000-0000-0000-0000-000000000002', '8d000000-0000-0000-0000-000000000001',
  repeat('d', 64), now() + interval '30 days'
);
select is(
  public.revoke_practice_supervisor_link(
    '5d000000-0000-0000-0000-000000000002', '8d000000-0000-0000-0000-000000000001'
  ),
  1,
  'the student can take the practice back from the supervisor'
);
reset role;

select lives_ok(
  $$select private.require_practice_log_open(
      '5d000000-0000-0000-0000-000000000002', '8d000000-0000-0000-0000-000000000001')$$,
  'the log opens again when the link is revoked'
);

-- Direkte innsending virker fortsatt (veilederen har alt bekreftet hele loggen).
set local role authenticated;
select set_config('request.jwt.claim.sub', '2d000000-0000-0000-0000-000000000004', true);
select is(
  public.submit_practice(
    '5d000000-0000-0000-0000-000000000002', '8d000000-0000-0000-0000-000000000001'
  ) ->> 'status',
  'submitted',
  'submit_practice still submits directly for the student'
);
reset role;

select finish();

rollback;
