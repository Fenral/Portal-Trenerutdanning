begin;

select plan(9);

delete from public.outbox_events;
create temp table submitted as
select id, enrollment_id, activity_id from public.assignment_submissions
where status = 'submitted' limit 1;
create temp table waiting as
select enrollment.id as enrollment_id, submitted.activity_id
from public.enrollments as enrollment, submitted
where enrollment.course_run_id = 'b1030000-0000-0000-0000-000000000001'
  and enrollment.status = 'active'
  and not exists (
    select 1 from public.assignment_submissions as submission
    where submission.enrollment_id = enrollment.id
      and submission.activity_id = submitted.activity_id
  )
limit 1;
grant select on submitted, waiting to authenticated;

set local role authenticated;
select set_config('request.jwt.claims',
  '{"sub":"d0000000-0000-0000-0000-000000000001","role":"authenticated"}', true);
select public.review_assignment_submission(
  (select id from submitted), 'request_revision', null, 'Hemmelig kommentar',
  now() + interval '20 days', 'Trenger mer tid');
reset role;

select is(
  (select count(*)::integer from public.outbox_events
   where payload ->> 'template' = 'review_result'
     and payload ? 'deadlineAt'),
  1, 'a review with a new deadline gives one e-mail with the deadline'
);
select is(
  (select count(*)::integer from public.outbox_events
   where payload ->> 'template' = 'new_deadline'),
  0, 'and no separate deadline e-mail'
);
select is(
  (select count(*)::integer from public.outbox_events
   where payload::text like '%Hemmelig%' or payload::text like '%mer tid%'),
  0, 'comments and reasons never reach the e-mail queue'
);

select is(
  (select payload ->> 'path' from public.outbox_events
   where payload ->> 'template' = 'review_result'),
  (select '/student/assignments/' || submitted.activity_id || '?kurs='
     || enrollment.course_run_id
   from submitted join public.enrollments as enrollment
     on enrollment.id = submitted.enrollment_id),
  'the e-mail links straight to the assignment'
);

set local role authenticated;
select public.grant_assignment_deadline(
  (select enrollment_id from waiting), (select activity_id from waiting),
  now() + interval '20 days', 'Syk');
reset role;
select is(
  (select payload ->> 'enrollmentId' from public.outbox_events
   where payload ->> 'template' = 'new_deadline'),
  (select enrollment_id::text from waiting), 'a new deadline is e-mailed'
);

set local role authenticated;
select set_config('request.jwt.claims',
  '{"sub":"d0000000-0000-0000-0000-000000000001","role":"authenticated"}', true);
select public.save_course_session(
  'b1030000-0000-0000-0000-000000000001', null, 'Ny samling',
  '2089-01-01 09:00+01', '2089-01-01 16:00+01', 'Losby', 'regular', false,
  'Ny samling: Ny samling', '');
reset role;
select is(
  (select count(*)::integer from public.outbox_events
   where payload ->> 'template' = 'session_change'),
  0, 'an added session is not e-mailed'
);

set local role authenticated;
select public.cancel_course_session(
  (select id from public.course_sessions where title = 'Ny samling'),
  null, 'Avlyst: Ny samling', '');
reset role;
select is(
  (select count(*) from public.outbox_events
   where payload ->> 'template' = 'session_change'
     and payload ->> 'detail' = 'Avlyst: Ny samling'),
  (select count(*) from public.enrollments
   where course_run_id = 'b1030000-0000-0000-0000-000000000001'
     and status = 'active'),
  'a cancelled session is e-mailed to every active participant'
);

select is(
  (select distinct payload ->> 'path' from public.outbox_events
   where payload ->> 'detail' = 'Avlyst: Ny samling'),
  (select '/student/tavle?kurs=' || course_run_id || '#' || id
   from public.course_announcements where title = 'Avlyst: Ny samling'),
  'and links straight to the announcement'
);

-- Vurdert praksiskrav: rett til kravet på praksissiden.
insert into public.practice_requirements (id, activity_id, kind, title, description)
select '37000000-0000-0000-0000-000000000001', activity_id, 'mandatory',
  'Testkrav', 'Test' from public.practice_definitions limit 1;
insert into public.practice_requirement_events (
  enrollment_id, requirement_id, status, actor_profile_id)
select id, '37000000-0000-0000-0000-000000000001', 'approved', profile_id
from public.enrollments where id = (select enrollment_id from waiting);
select is(
  (select payload ->> 'path' from public.outbox_events
   where payload ->> 'path' like '%#krav-%'),
  (select '/student/practice?kurs=' || course_run_id
     || '#krav-37000000-0000-0000-0000-000000000001'
   from public.enrollments where id = (select enrollment_id from waiting)),
  'a reviewed practice requirement links straight to the requirement'
);

select * from finish();
rollback;
