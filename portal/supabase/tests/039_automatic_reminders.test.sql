begin;

select plan(15);

-- Emil (Trener 3) har to innleveringer; fristen for den ene flyttes hit.
create temp table target as
select enrollment.id as enrollment_id, enrollment.profile_id,
  (select activity.id from public.activities as activity
   join public.learning_paths as path on path.id = activity.learning_path_id
   where path.course_run_id = enrollment.course_run_id
     and path.status = 'published' and activity.activity_type = 'assignment'
   order by activity.id limit 1) as activity_id
from public.enrollments as enrollment
where enrollment.profile_id = 'c0000000-0000-0000-0000-000000000006';
grant select on target to authenticated;

delete from public.outbox_events;
-- Langt fram i tid, så seedens egne frister og samlinger ikke blander seg inn.
insert into public.assignment_deadline_overrides (
  enrollment_id, course_run_id, learning_path_id, activity_id, deadline,
  reason, granted_by
)
select target.enrollment_id, path.course_run_id, path.id, activity.id,
  '2030-06-30 21:59:00+00', 'Prøve', 'c0000000-0000-0000-0000-000000000001'
from target
join public.activities as activity on activity.id = target.activity_id
join public.learning_paths as path on path.id = activity.learning_path_id;
delete from public.outbox_events;

select is(
  public.enqueue_automatic_reminders('2030-06-10 10:00+00'), 0,
  'nothing is sent more than 14 days before'
);
select is(
  public.enqueue_automatic_reminders('2030-06-20 02:00+00'), 0,
  'nothing is sent at night'
);
select is(
  public.enqueue_automatic_reminders('2030-06-18 10:00+00'), 1,
  'the first reminder is queued'
);
select is(
  public.enqueue_automatic_reminders('2030-06-19 10:00+00'), 0,
  'it is queued once'
);
select is(
  (select payload ->> 'dueDate' from public.outbox_events), '2030-06-30',
  'the date is the Norwegian one'
);
select matches(
  (select payload ->> 'path' from public.outbox_events),
  '^/student/assignments\?kurs=', 'the link goes to the exams'
);

-- Studenten skrur påminnelsene av.
set local role authenticated;
select set_config('request.jwt.claims',
  '{"sub":"d0000000-0000-0000-0000-000000000006","role":"authenticated"}', true);
select lives_ok(
  'select public.set_reminder_emails(false)', 'a student can turn them off'
);
select is(
  (select reminder_emails from public.notification_preferences), false,
  'the student sees the choice'
);
select set_config('request.jwt.claims',
  '{"sub":"d0000000-0000-0000-0000-000000000007","role":"authenticated"}', true);
select is_empty(
  'select * from public.notification_preferences', 'others do not see it'
);
select throws_ok(
  'select public.enqueue_automatic_reminders()', '42501', null,
  'only the mail job can queue reminders'
);
reset role;
select is(
  public.enqueue_automatic_reminders('2030-06-28 10:00+00'), 0,
  'no reminder after turning them off'
);
update public.notification_preferences set reminder_emails = true;
select is(
  public.enqueue_automatic_reminders('2030-06-28 10:00+00'), 1,
  'the last reminder comes when they are on again'
);

-- Samling og praksis, prøvd rundt en samling som finnes.
delete from public.outbox_events;
create temp table next_session as
select session.id, session.starts_at from public.course_sessions as session
join public.enrollments as enrollment
  on enrollment.course_run_id = session.course_run_id
join target on target.enrollment_id = enrollment.id
where session.is_required and session.session_type = 'regular'
order by session.starts_at desc limit 1;
select public.enqueue_automatic_reminders((select starts_at::date - 5 + time '10:00' from next_session));
select is(
  (select count(*)::integer from public.outbox_events
   where payload ->> 'enrollmentId' = (select enrollment_id::text from target)
     and payload ->> 'path' like '/student/sessions/' || (select id from next_session) || '?kurs=%'),
  1, 'the session is announced a week ahead with a link to it'
);

update public.practice_definitions set deadline_on = '2030-11-01',
  next_review_on = '2031-02-01', third_deadline_on = '2031-05-01'
where activity_id in (
  select activity.id from public.activities as activity
  join public.learning_paths as path on path.id = activity.learning_path_id
  join public.enrollments as enrollment on enrollment.course_run_id = path.course_run_id
  join target on target.enrollment_id = enrollment.id);
delete from public.outbox_events;
select ok(
  public.enqueue_automatic_reminders('2030-10-05 10:00+00') > 0,
  'practice is reminded a month ahead'
);
select is(
  (select count(*)::integer from public.outbox_events
   where payload ->> 'path' not like '/student/practice?kurs=%'),
  0, 'the link goes to the practice page'
);

select * from finish();
rollback;
