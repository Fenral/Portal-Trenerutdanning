begin;

select plan(8);

select ok(
  not has_function_privilege('anon', 'public.student_message_recipients()', 'EXECUTE'),
  'anonymous callers cannot list message recipients'
);

-- Testdata: kurs A (kjøringsrolle lærer + malrolle leder), kurs B (annen
-- lærer). S1 er aktiv på A, S2 er kun invitert på A, T1 er lærer på A.

insert into auth.users (id, email, email_confirmed_at)
values
  ('27000000-0000-0000-0000-000000000001', 'rcp-teacher-a@example.invalid', now()),
  ('27000000-0000-0000-0000-000000000002', 'rcp-lead-a@example.invalid', now()),
  ('27000000-0000-0000-0000-000000000003', 'rcp-teacher-b@example.invalid', now()),
  ('27000000-0000-0000-0000-000000000004', 'rcp-student1@example.invalid', now()),
  ('27000000-0000-0000-0000-000000000005', 'rcp-student2@example.invalid', now()),
  ('27000000-0000-0000-0000-000000000006', 'rcp-former-a@example.invalid', now());

insert into public.profiles (id, display_name, normalized_email)
values
  ('17000000-0000-0000-0000-000000000001', 'Mottaker Laerer A', 'rcp-teacher-a@example.invalid'),
  ('17000000-0000-0000-0000-000000000002', 'Mottaker Leder A', 'rcp-lead-a@example.invalid'),
  ('17000000-0000-0000-0000-000000000003', 'Mottaker Laerer B', 'rcp-teacher-b@example.invalid'),
  ('17000000-0000-0000-0000-000000000004', 'Mottaker Student 1', 'rcp-student1@example.invalid'),
  ('17000000-0000-0000-0000-000000000005', 'Mottaker Student 2', 'rcp-student2@example.invalid'),
  ('17000000-0000-0000-0000-000000000006', 'Mottaker Avgaatt A', 'rcp-former-a@example.invalid');

insert into public.user_accounts (user_id, profile_id, normalized_email)
values
  ('27000000-0000-0000-0000-000000000001', '17000000-0000-0000-0000-000000000001', 'rcp-teacher-a@example.invalid'),
  ('27000000-0000-0000-0000-000000000002', '17000000-0000-0000-0000-000000000002', 'rcp-lead-a@example.invalid'),
  ('27000000-0000-0000-0000-000000000003', '17000000-0000-0000-0000-000000000003', 'rcp-teacher-b@example.invalid'),
  ('27000000-0000-0000-0000-000000000004', '17000000-0000-0000-0000-000000000004', 'rcp-student1@example.invalid'),
  ('27000000-0000-0000-0000-000000000005', '17000000-0000-0000-0000-000000000005', 'rcp-student2@example.invalid'),
  ('27000000-0000-0000-0000-000000000006', '17000000-0000-0000-0000-000000000006', 'rcp-former-a@example.invalid');

insert into public.course_templates (id, code, title, level)
values ('37000000-0000-0000-0000-000000000001', 'RCP_T1', 'Mottakertest Trener 1', 1);

insert into public.course_runs (id, template_id, title, start_year, starts_on, ends_on, status)
values
  ('47000000-0000-0000-0000-000000000001', '37000000-0000-0000-0000-000000000001', 'Mottakertest A', 2027, '2027-02-01', '2027-10-31', 'active'),
  ('47000000-0000-0000-0000-000000000002', '37000000-0000-0000-0000-000000000001', 'Mottakertest B', 2027, '2027-02-01', '2027-10-31', 'active');

insert into public.role_assignments (profile_id, role, course_run_id, granted_by)
values
  ('17000000-0000-0000-0000-000000000001', 'course_teacher', '47000000-0000-0000-0000-000000000001', '17000000-0000-0000-0000-000000000001'),
  ('17000000-0000-0000-0000-000000000003', 'course_teacher', '47000000-0000-0000-0000-000000000002', '17000000-0000-0000-0000-000000000001');

-- Malrolle: gjelder alle kjøringer av malen, også kurs A.
insert into public.role_assignments (profile_id, role, course_template_id, granted_by)
values ('17000000-0000-0000-0000-000000000002', 'course_lead', '37000000-0000-0000-0000-000000000001', '17000000-0000-0000-0000-000000000001');

-- Tilbaketrukket lærerrolle på kurs A skal ikke kunne kontaktes.
insert into public.role_assignments (profile_id, role, course_run_id, granted_by, revoked_at)
values ('17000000-0000-0000-0000-000000000006', 'course_teacher', '47000000-0000-0000-0000-000000000001', '17000000-0000-0000-0000-000000000001', now());

insert into public.enrollments (id, course_run_id, profile_id, status)
values
  ('67000000-0000-0000-0000-000000000001', '47000000-0000-0000-0000-000000000001', '17000000-0000-0000-0000-000000000004', 'active'),
  ('67000000-0000-0000-0000-000000000002', '47000000-0000-0000-0000-000000000001', '17000000-0000-0000-0000-000000000005', 'invited');

set local role authenticated;
select set_config('request.jwt.claim.sub', '27000000-0000-0000-0000-000000000004', true);

select is(
  (
    select array_agg(recipient.display_name order by recipient.display_name)
    from public.student_message_recipients() as recipient
  ),
  array['Mottaker Laerer A', 'Mottaker Leder A'],
  'active student sees run-scoped teacher and template-scoped lead, not revoked or other-course staff'
);

select is(
  (
    select array_agg(distinct recipient.enrollment_id)
    from public.student_message_recipients() as recipient
  ),
  array['67000000-0000-0000-0000-000000000001'::uuid],
  'every recipient row carries the student own enrollment'
);

select is(
  (
    select array_agg(distinct recipient.course_title)
    from public.student_message_recipients() as recipient
  ),
  array['Mottakertest A'],
  'recipient rows carry the course run title'
);

-- Listen er autoritativ: paret den returnerer skal faktisk kunne brukes.
select isnt(
  (
    select public.send_message(
      recipient.enrollment_id,
      recipient.profile_id,
      'Hei, jeg har et spørsmål om innleveringen.'
    )
    from public.student_message_recipients() as recipient
    where recipient.display_name = 'Mottaker Leder A'
  ),
  null,
  'student can start a thread with a listed recipient'
);

-- Kun invitert: send_message ville avvist, og lista viser derfor ingen.
select set_config('request.jwt.claim.sub', '27000000-0000-0000-0000-000000000005', true);

select is(
  (select count(*)::integer from public.student_message_recipients()),
  0,
  'invited-only student gets no recipients'
);

-- Læreren selv har ingen påmelding og skal ikke få en liste.
select set_config('request.jwt.claim.sub', '27000000-0000-0000-0000-000000000001', true);

select is(
  (select count(*)::integer from public.student_message_recipients()),
  0,
  'course teacher without enrollment gets no recipients'
);

-- Lærer på annet kurs ser fortsatt ingenting av kurs A.
select set_config('request.jwt.claim.sub', '27000000-0000-0000-0000-000000000003', true);

select is(
  (select count(*)::integer from public.student_message_recipients()),
  0,
  'teacher of another course gets no recipients'
);

reset role;

select * from finish();

rollback;
