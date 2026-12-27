begin;

select plan(13);

-- Bygger på seed.sql. Ada er administrator, Liv er kursleder.
insert into public.course_sessions
  (id, course_run_id, title, starts_at, ends_at, sort_order)
values
  ('f1000000-0000-0000-0000-000000000001', 'b1020000-0000-0000-0000-000000000001',
   'Testsamling A', '2090-01-10 09:00+01', '2090-01-10 16:00+01', 90),
  ('f1000000-0000-0000-0000-000000000002', 'b1020000-0000-0000-0000-000000000001',
   'Testsamling B', '2090-02-10 09:00+01', '2090-02-10 16:00+01', 91);

select ok(
  not has_function_privilege('anon',
    'public.cancel_course_session(uuid, text, text, text)', 'EXECUTE'),
  'anon cannot cancel sessions'
);

set local role authenticated;
select set_config('request.jwt.claims',
  '{"sub":"d0000000-0000-0000-0000-000000000004","role":"authenticated"}', true);

select throws_ok(
  $$select public.save_course_session(
    'b1020000-0000-0000-0000-000000000001', 'f1000000-0000-0000-0000-000000000001',
    'Testsamling A', '2090-01-11 09:00+01', '2090-01-11 16:00+01', null, 'regular', true)$$,
  '42501', 'COURSE_SESSION_CHANGE_FORBIDDEN', 'a course lead cannot change a session'
);
select throws_ok(
  $$select public.cancel_course_session('f1000000-0000-0000-0000-000000000001')$$,
  '42501', 'COURSE_SESSION_CHANGE_FORBIDDEN', 'a course lead cannot cancel a session'
);

select set_config('request.jwt.claims',
  '{"sub":"d0000000-0000-0000-0000-000000000001","role":"authenticated"}', true);

select lives_ok(
  $$select public.save_course_session(
    'b1020000-0000-0000-0000-000000000001', 'f1000000-0000-0000-0000-000000000001',
    'Testsamling A', '2090-03-10 09:00+01', '2090-03-10 16:00+01', 'Losby GK',
    'regular', true, 'Ny tid: Testsamling A', 'Ny dato')$$,
  'an administrator can move a session'
);
select throws_ok(
  $$select public.save_course_session(
    'b1020000-0000-0000-0000-000000000001', 'f1000000-0000-0000-0000-000000000001',
    'Testsamling A', '2090-03-10 16:00+01', '2090-03-10 09:00+01', null, 'regular', true)$$,
  '22023', 'COURSE_SESSION_INVALID', 'a session cannot end before it starts'
);
select throws_ok(
  $$select public.save_course_session(
    'b1030000-0000-0000-0000-000000000001', 'f1000000-0000-0000-0000-000000000001',
    'Testsamling A', '2090-03-10 09:00+01', '2090-03-10 16:00+01', null, 'regular', true)$$,
  '22023', 'COURSE_SESSION_NOT_FOUND', 'a session cannot be reached through another course'
);

reset role;

select ok(
  (select a.sort_order > b.sort_order
   from public.course_sessions a, public.course_sessions b
   where a.id = 'f1000000-0000-0000-0000-000000000001'
     and b.id = 'f1000000-0000-0000-0000-000000000002'),
  'the order follows the dates'
);
select is(
  (select ends_on from public.course_runs
   where id = 'b1020000-0000-0000-0000-000000000001'),
  '2090-03-10'::date, 'the course period covers the moved session'
);
select is(
  (select author_name from public.course_announcements
   where course_run_id = 'b1020000-0000-0000-0000-000000000001'
     and title = 'Ny tid: Testsamling A'),
  'Trenerutdanningen', 'participants are told on the board'
);

insert into public.attendance_records
  (enrollment_id, course_run_id, session_id, planned_minutes, present_minutes,
   reason, recorded_by)
select enrollment.id, enrollment.course_run_id,
  'f1000000-0000-0000-0000-000000000001', 420, 420, 'Tatt et annet sted',
  (select profile_id from public.user_accounts
   where user_id = 'd0000000-0000-0000-0000-000000000001')
from public.enrollments as enrollment
where enrollment.course_run_id = 'b1020000-0000-0000-0000-000000000001'
limit 1;

set local role authenticated;
select lives_ok(
  $$select public.cancel_course_session(
    'f1000000-0000-0000-0000-000000000001', 'Få påmeldte',
    'Avlyst: Testsamling A', 'Avlyst')$$,
  'an administrator can cancel a session with attendance recorded in advance'
);
reset role;

select is(
  (select count(*)::integer from public.course_sessions
   where id = 'f1000000-0000-0000-0000-000000000001'),
  0, 'the cancelled session is gone'
);
select is(
  (select jsonb_array_length(before_data -> 'attendance') from public.audit_events
   where action = 'course_session.cancelled'
     and entity_id = 'f1000000-0000-0000-0000-000000000001'),
  1, 'the audit trail keeps the attendance'
);

update public.course_sessions
set starts_at = '2020-01-01 09:00+01', ends_at = '2020-01-01 16:00+01'
where id = 'f1000000-0000-0000-0000-000000000002';
set local role authenticated;
select throws_ok(
  $$select public.cancel_course_session('f1000000-0000-0000-0000-000000000002')$$,
  '22023', 'COURSE_SESSION_ALREADY_STARTED', 'a held session cannot be cancelled'
);

select * from finish();
rollback;
