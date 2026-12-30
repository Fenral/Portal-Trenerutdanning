-- Ingen blir stående uten beskjed: beskjeder når noe har stoppet opp, og de
-- fire nye signalene under «Krever handling».

begin;

select plan(37);

select ok(
  not has_function_privilege(
    'authenticated', 'public.enqueue_follow_ups(timestamptz)', 'EXECUTE'),
  'only the mail job can queue follow-ups'
);
select ok(
  not has_function_privilege(
    'authenticated', 'public.queue_practice_mentor_email(uuid)', 'EXECUTE')
  and not has_function_privilege(
    'authenticated', 'public.mark_practice_link_emailed(uuid, text)', 'EXECUTE')
  and not has_function_privilege(
    'authenticated', 'public.get_practice_mentor_mail(uuid)', 'EXECUTE'),
  'a participant can never reach the mentor link'
);

-- Testdata: administrator A, kurslærer T, deltaker S1 og S2 på et eget kurs.
insert into auth.users (id, email, email_confirmed_at, last_sign_in_at)
values
  ('2f000000-0000-0000-0000-000000000001', 'fu-admin@example.invalid', now(), now()),
  ('2f000000-0000-0000-0000-000000000002', 'fu-teacher@example.invalid', now(), now()),
  ('2f000000-0000-0000-0000-000000000003', 'fu-student1@example.invalid', now(), now()),
  ('2f000000-0000-0000-0000-000000000004', 'fu-student2@example.invalid', now(), now());
insert into public.profiles (id, display_name, normalized_email)
values
  ('1f000000-0000-0000-0000-000000000001', 'Fu Admin', 'fu-admin@example.invalid'),
  ('1f000000-0000-0000-0000-000000000002', 'Fu Laerer', 'fu-teacher@example.invalid'),
  ('1f000000-0000-0000-0000-000000000003', 'Fu Student 1', 'fu-student1@example.invalid'),
  ('1f000000-0000-0000-0000-000000000004', 'Fu Student 2', 'fu-student2@example.invalid');
insert into public.user_accounts (user_id, profile_id, normalized_email, is_active)
values
  ('2f000000-0000-0000-0000-000000000001', '1f000000-0000-0000-0000-000000000001', 'fu-admin@example.invalid', true),
  ('2f000000-0000-0000-0000-000000000002', '1f000000-0000-0000-0000-000000000002', 'fu-teacher@example.invalid', true),
  ('2f000000-0000-0000-0000-000000000003', '1f000000-0000-0000-0000-000000000003', 'fu-student1@example.invalid', true),
  ('2f000000-0000-0000-0000-000000000004', '1f000000-0000-0000-0000-000000000004', 'fu-student2@example.invalid', true);
insert into public.course_templates (id, code, title, level)
values ('3f000000-0000-0000-0000-000000000001', 'FU1', 'Oppfølgingskurs', 1);
insert into public.course_runs
  (id, template_id, title, start_year, starts_on, ends_on, status)
values (
  '4f000000-0000-0000-0000-000000000001',
  '3f000000-0000-0000-0000-000000000001',
  'Oppfølgingskurs', 2026, current_date - 60, current_date + 300, 'active'
);
insert into public.role_assignments (profile_id, role, granted_by)
values ('1f000000-0000-0000-0000-000000000001', 'administrator',
  '1f000000-0000-0000-0000-000000000001');
insert into public.enrollments (id, course_run_id, profile_id, status)
values
  ('5f000000-0000-0000-0000-000000000001', '4f000000-0000-0000-0000-000000000001', '1f000000-0000-0000-0000-000000000003', 'active'),
  ('5f000000-0000-0000-0000-000000000002', '4f000000-0000-0000-0000-000000000001', '1f000000-0000-0000-0000-000000000004', 'active');
insert into public.learning_paths (id, course_run_id, title, status, created_by)
values ('6f000000-0000-0000-0000-000000000001',
  '4f000000-0000-0000-0000-000000000001', 'Løp', 'draft',
  '1f000000-0000-0000-0000-000000000001');
insert into public.modules (id, learning_path_id, title, sort_order)
values ('7f000000-0000-0000-0000-000000000001',
  '6f000000-0000-0000-0000-000000000001', 'Praksis', 1);
insert into public.activities
  (id, learning_path_id, module_id, title, activity_type, completion_mode,
   required, weight, sort_order)
values ('8f000000-0000-0000-0000-000000000001',
  '6f000000-0000-0000-0000-000000000001',
  '7f000000-0000-0000-0000-000000000001',
  'Praksis i klubb', 'practice', 'practice_approved', true, 1, 1);
insert into public.practice_definitions
  (activity_id, required_minutes, max_planning_minutes, approval_mode, created_by)
values ('8f000000-0000-0000-0000-000000000001', 60, 0, 'manual_review',
  '1f000000-0000-0000-0000-000000000001');
update public.practice_definitions set deadline_on = '2030-03-01',
  next_review_on = '2030-06-01', third_deadline_on = '2030-09-01'
where activity_id = '8f000000-0000-0000-0000-000000000001';
update public.learning_paths
set status = 'published', published_at = now(),
    published_by = '1f000000-0000-0000-0000-000000000001'
where id = '6f000000-0000-0000-0000-000000000001';
insert into public.practice_entries
  (enrollment_id, course_run_id, learning_path_id, activity_id,
   occurred_on, minutes, category, description, idempotency_key, created_by)
values ('5f000000-0000-0000-0000-000000000002',
  '4f000000-0000-0000-0000-000000000001',
  '6f000000-0000-0000-0000-000000000001',
  '8f000000-0000-0000-0000-000000000001',
  current_date - 20, 70, 'delivery', 'Trente J13-gruppa', gen_random_uuid(),
  '1f000000-0000-0000-0000-000000000004');
insert into public.practice_supervisors (enrollment_id, full_name, email)
values ('5f000000-0000-0000-0000-000000000002', 'Mona Mentor',
  'mona@example.invalid');
insert into public.course_sessions
  (id, course_run_id, title, starts_at, ends_at, sort_order)
values ('9f000000-0000-0000-0000-000000000001',
  '4f000000-0000-0000-0000-000000000001', 'Samling 1',
  now() - interval '1 day 6 hours', now() - interval '1 day', 1);

create function pg_temp.act_as(suffix text) returns void language sql as $$
  select set_config('request.jwt.claim.sub',
    '2f000000-0000-0000-0000-00000000000' || suffix, true)
$$;
-- Radene under «Krever handling» for testkurset, sett av administrator.
create function pg_temp.attention() returns text language sql as $$
  select coalesce(string_agg(
    item.kind || ':' || item.item_count, ', ' order by item.kind), '')
  from public.list_admin_attention() as item
  where item.course_run_id = '4f000000-0000-0000-0000-000000000001'
$$;
-- En formiddag i norsk tid, et gitt antall dager fra i dag.
create function pg_temp.morning(days integer default 0) returns timestamptz
language sql as $$
  select ((now() at time zone 'Europe/Oslo')::date + days + time '10:00')
    at time zone 'Europe/Oslo'
$$;
create function pg_temp.queued(wanted text) returns integer language sql as $$
  select count(*)::integer from public.outbox_events
  where payload ->> 'template' = wanted
    and (payload ->> 'enrollmentId' like '5f000000-%'
      or payload ->> 'courseRunId' = '4f000000-0000-0000-0000-000000000001')
$$;
create temp table sent (link uuid);
grant all on sent to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Krever handling
-- ---------------------------------------------------------------------------
set local role authenticated;
select pg_temp.act_as('3');
select throws_ok(
  'select * from public.list_admin_attention()', '42501',
  'ADMIN_ATTENTION_FORBIDDEN', 'a participant cannot read the list'
);
select pg_temp.act_as('1');
select is(pg_temp.attention(), 'no_teacher:1',
  'a course without a teacher needs action');
reset role;
insert into public.role_assignments (profile_id, role, course_run_id, granted_by)
values ('1f000000-0000-0000-0000-000000000002', 'course_teacher',
  '4f000000-0000-0000-0000-000000000001',
  '1f000000-0000-0000-0000-000000000001');
set local role authenticated;
select is(pg_temp.attention(), '', 'a course in order shows nothing');

-- Mentoren får praksisen og svarer ikke.
select pg_temp.act_as('4');
insert into sent
select (public.request_practice_signoff(
  '5f000000-0000-0000-0000-000000000002',
  '8f000000-0000-0000-0000-000000000001', now() + interval '60 days'
) ->> 'linkId')::uuid;
reset role;
set local role service_role;
select lives_ok(
  $$select public.queue_practice_mentor_email((select link from sent))$$,
  'the mail job gets the e-mail to the mentor'
);
select is(
  public.get_practice_mentor_mail((select link from sent)) ->> 'supervisorEmail',
  'mona@example.invalid', 'the mail job reads who the mentor is'
);
select lives_ok(
  $$select public.mark_practice_link_emailed(
    (select link from sent), repeat('ab', 32))$$,
  'the link is valid once the e-mail is sent'
);
reset role;
select is(pg_temp.queued('mentor_signoff'), 1, 'one e-mail is queued');
select isnt(
  (select emailed_at from public.practice_supervisor_links
   where id = (select link from sent)), null,
  'the time the mentor got the e-mail is kept'
);
select public.enqueue_follow_ups(pg_temp.morning(6));
select is(pg_temp.queued('mentor_reminder'), 0,
  'the mentor is not reminded before seven days');
select public.enqueue_follow_ups(pg_temp.morning(8));
select is(pg_temp.queued('mentor_reminder'), 1,
  'the mentor is reminded after seven days');
select public.enqueue_follow_ups(pg_temp.morning(20));
select is(pg_temp.queued('mentor_reminder'), 1, 'the mentor is reminded once');

set local role authenticated;
select pg_temp.act_as('1');
select is(pg_temp.attention(), '', 'a mentor gets fourteen days first');
reset role;
update public.practice_supervisor_links
set created_at = now() - interval '15 days', expires_at = now() + interval '40 days'
where id = (select link from sent);
set local role authenticated;
select is(pg_temp.attention(), 'mentor_silent:1',
  'a mentor who has not answered in fourteen days needs action');
select is(
  (select item.participant_name from public.list_admin_attention() as item
   where item.kind = 'mentor_silent'
     and item.course_run_id = '4f000000-0000-0000-0000-000000000001'),
  'Fu Student 2', 'the row names the participant');
select public.decide_practice_as_administrator(
  '5f000000-0000-0000-0000-000000000002',
  '8f000000-0000-0000-0000-000000000001', true, null);
select is(pg_temp.attention(), '',
  'the row is gone when the administrator has decided');
reset role;
select is(
  public.get_practice_mentor_mail((select link from sent)), null,
  'no e-mail goes to the mentor after the decision'
);

-- Velkomst-e-posten kom fram, og deltakeren logger aldri inn.
update auth.users set last_sign_in_at = null
where id = '2f000000-0000-0000-0000-000000000003';
with welcome as (
  insert into public.outbox_events
    (event_type, idempotency_key, payload, status, delivered_at, created_at)
  values ('notification.email', 'fu-welcome',
    jsonb_build_object('template', 'welcome',
      'enrollmentId', '5f000000-0000-0000-0000-000000000001'),
    'delivered', now() - interval '13 days', now() - interval '13 days')
  returning id
)
insert into public.notification_deliveries
  (outbox_event_id, provider_message_id, delivered_at)
select id, 'fake:1', now() - interval '13 days' from welcome;
set local role authenticated;
select is(pg_temp.attention(), '', 'thirteen days without login is not yet a case');
reset role;
update public.outbox_events set delivered_at = now() - interval '15 days'
where idempotency_key = 'fu-welcome';
set local role authenticated;
select is(pg_temp.attention(), 'never_signed_in:1',
  'never logged in after fourteen days needs action');
reset role;
update auth.users set last_sign_in_at = now()
where id = '2f000000-0000-0000-0000-000000000003';
set local role authenticated;
select is(pg_temp.attention(), '', 'the row is gone after the first login');
reset role;

-- Oppmøte: S1 er ført med halv tid, S2 er ikke ført.
insert into public.attendance_records
  (enrollment_id, course_run_id, session_id, planned_minutes, present_minutes,
   reason, recorded_by)
values ('5f000000-0000-0000-0000-000000000001',
  '4f000000-0000-0000-0000-000000000001',
  '9f000000-0000-0000-0000-000000000001', 360, 180, 'Dro tidlig',
  '1f000000-0000-0000-0000-000000000002');
set local role authenticated;
select is(pg_temp.attention(), 'low_attendance:1',
  'attendance under 80 % needs action');
reset role;
update public.attendance_records set present_minutes = 288
where enrollment_id = '5f000000-0000-0000-0000-000000000001';
set local role authenticated;
select is(pg_temp.attention(), '', 'exactly 80 % is enough');
reset role;

-- ---------------------------------------------------------------------------
-- Kurslæreren: oppmøtet er ikke ført dagen etter samlingen
-- ---------------------------------------------------------------------------
select is(public.enqueue_follow_ups(
  ((now() at time zone 'Europe/Oslo')::date + time '03:00')
    at time zone 'Europe/Oslo'), 0, 'nothing is queued at night');
select public.enqueue_follow_ups(pg_temp.morning());
select is(pg_temp.queued('attendance_reminder'), 1,
  'the teacher is told the day after');
select is(
  (select payload ->> 'recipientProfileId' from public.outbox_events
   where payload ->> 'template' = 'attendance_reminder'
     and payload ->> 'courseRunId' = '4f000000-0000-0000-0000-000000000001'),
  '1f000000-0000-0000-0000-000000000002', 'the e-mail goes to the teacher');
select public.enqueue_follow_ups(pg_temp.morning(1));
select is(pg_temp.queued('attendance_reminder'), 1, 'the teacher is told once');
delete from public.outbox_events
where payload ->> 'template' = 'attendance_reminder';
insert into public.attendance_records
  (enrollment_id, course_run_id, session_id, planned_minutes, present_minutes,
   reason, recorded_by)
values ('5f000000-0000-0000-0000-000000000002',
  '4f000000-0000-0000-0000-000000000001',
  '9f000000-0000-0000-0000-000000000001', 360, 360, 'Til stede',
  '1f000000-0000-0000-0000-000000000002');
select public.enqueue_follow_ups(pg_temp.morning());
select is(pg_temp.queued('attendance_reminder'), 0,
  'nothing is sent when everyone is recorded');

-- ---------------------------------------------------------------------------
-- Deltakeren: fristen gikk ut uten levering
-- ---------------------------------------------------------------------------
-- S2 er godkjent over. S1 har ikke levert praksisen med frist 1. mars 2030.
select public.enqueue_follow_ups('2030-03-01 12:00+01');
select is(pg_temp.queued('deadline_passed'), 0,
  'nothing is sent on the day of the deadline');
select public.enqueue_follow_ups('2030-03-02 09:00+01');
select is(pg_temp.queued('deadline_passed'), 1,
  'the participant is told the morning after, and only the one who is missing');
select is(
  (select payload - 'template' from public.outbox_events
   where payload ->> 'template' = 'deadline_passed'
     and payload ->> 'enrollmentId' = '5f000000-0000-0000-0000-000000000001'),
  jsonb_build_object(
    'enrollmentId', '5f000000-0000-0000-0000-000000000001',
    'detail', 'Praksis', 'dueDate', '2030-03-01',
    'nextDueDate', '2030-06-01', 'exhausted', false,
    'path', '/student/practice?kurs=4f000000-0000-0000-0000-000000000001'),
  'the e-mail says which deadline passed and when the next attempt is due');
select public.enqueue_follow_ups('2030-03-03 09:00+01');
select is(pg_temp.queued('deadline_passed'), 1, 'the participant is told once');
delete from public.outbox_events where payload ->> 'template' = 'deadline_passed';
select public.enqueue_follow_ups('2030-03-06 09:00+01');
select is(pg_temp.queued('deadline_passed'), 0,
  'a deadline that passed long ago is not brought up again');

-- Siste frist: ingen forsøk igjen.
select public.enqueue_follow_ups('2030-09-02 09:00+02');
select is(
  (select payload ->> 'exhausted' from public.outbox_events
   where payload ->> 'template' = 'deadline_passed'
     and payload ->> 'enrollmentId' = '5f000000-0000-0000-0000-000000000001'),
  'true', 'after the third deadline the e-mail says the attempts are used');

-- Avmelding gjelder også denne.
delete from public.outbox_events where payload ->> 'template' = 'deadline_passed';
insert into public.notification_preferences (profile_id, reminder_emails)
values ('1f000000-0000-0000-0000-000000000003', false);
select public.enqueue_follow_ups('2030-06-02 09:00+02');
select is(pg_temp.queued('deadline_passed'), 0,
  'a participant who turned reminders off gets none');
update public.notification_preferences set reminder_emails = true;
select public.enqueue_follow_ups('2030-06-02 09:00+02');
select is(pg_temp.queued('deadline_passed'), 1,
  'the second deadline is followed up as well');

-- Levert før fristen og sendt tilbake: da er det ikke fristen som stoppet.
delete from public.outbox_events where payload ->> 'template' = 'deadline_passed';
insert into public.practice_submissions
  (enrollment_id, course_run_id, learning_path_id, activity_id, version_number,
   status, submitted_by, submitted_at, total_minutes, delivery_minutes,
   planning_minutes, included_entry_ids, approval_mode)
values ('5f000000-0000-0000-0000-000000000001',
  '4f000000-0000-0000-0000-000000000001',
  '6f000000-0000-0000-0000-000000000001',
  '8f000000-0000-0000-0000-000000000001', 1, 'revision_required',
  '1f000000-0000-0000-0000-000000000003', '2030-02-20 12:00+01', 60, 60, 0, array[gen_random_uuid()], 'manual_review');
select public.enqueue_follow_ups('2030-03-02 09:00+01');
select is(pg_temp.queued('deadline_passed'), 0,
  'a deadline met by a delivery is not followed up');

select * from finish();
rollback;
