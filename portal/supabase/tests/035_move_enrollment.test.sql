begin;

select plan(18);

-- Trener 3 · 2026–2027 har løp og arbeid. Et nytt T3-kurs får kopi av løpet.
insert into public.course_runs
  (id, template_id, title, start_year, starts_on, ends_on)
select 'f2000000-0000-0000-0000-000000000001', template_id, 'Trener 3 · nytt',
  2089, '2028-01-01', '2029-01-01'
from public.course_runs where id = 'b1030000-0000-0000-0000-000000000001';
insert into public.course_sessions
  (course_run_id, title, starts_at, ends_at, sort_order)
select 'f2000000-0000-0000-0000-000000000001', 'Samling ' || n,
  '2028-01-01 09:00+01'::timestamptz + make_interval(months => n),
  '2028-01-01 16:00+01'::timestamptz + make_interval(months => n), n
from generate_series(1, 6) as n;

create temp table person as
select enrollment.id, enrollment.profile_id
from public.enrollments as enrollment
join public.profiles as profile on profile.id = enrollment.profile_id
where profile.display_name in ('Emil Berg', 'Nora Nordmann')
order by profile.display_name;
grant select on person to authenticated;
create temp table emil as select * from person limit 1;
create temp table nora as select * from person offset 1 limit 1;
grant select on emil, nora to authenticated;

-- Emil: ett oppmøte gjøres til fullt fravær, og hen har en samtale.
update public.attendance_records set present_minutes = 0
where id = (
  select attendance.id from public.attendance_records as attendance
  join public.course_sessions as session on session.id = attendance.session_id
  where attendance.enrollment_id = (select id from emil)
  order by session.starts_at limit 1
);
insert into public.messages
  (course_run_id, enrollment_id, sender_profile_id, recipient_profile_id, body)
select 'b1030000-0000-0000-0000-000000000001', emil.id, emil.profile_id,
  (select profile_id from public.user_accounts
   where user_id = 'd0000000-0000-0000-0000-000000000004'), 'Hei'
from emil;

create temp table before_move as
select
  (select count(*) from public.activity_completions where enrollment_id in (select id from person)) as completions,
  (select count(*) from public.assignment_submissions where enrollment_id in (select id from person)) as submissions,
  (select count(*) from public.practice_entries where enrollment_id in (select id from person)) as entries,
  (select count(*) from public.attendance_records where enrollment_id = (select id from emil) and present_minutes > 0) as attendance,
  (select percentage from public.enrollment_progress where enrollment_id = (select id from nora)) as progress;

select ok(
  not has_function_privilege('anon', 'public.move_enrollment(uuid, uuid)', 'EXECUTE'),
  'anon cannot move participants'
);

set local role authenticated;
select set_config('request.jwt.claims',
  '{"sub":"d0000000-0000-0000-0000-000000000004","role":"authenticated"}', true);
select throws_ok(
  $$select public.move_enrollment((select id from emil), 'f2000000-0000-0000-0000-000000000001')$$,
  '42501', 'ENROLLMENT_MOVE_FORBIDDEN', 'a course lead cannot move a participant'
);

select set_config('request.jwt.claims',
  '{"sub":"d0000000-0000-0000-0000-000000000001","role":"authenticated"}', true);
select throws_ok(
  $$select public.move_enrollment((select id from emil), 'b1020000-0000-0000-0000-000000000001')$$,
  '22023', 'ENROLLMENT_MOVE_TARGET_INVALID', 'the level must be the same'
);
select throws_ok(
  $$select public.move_enrollment((select id from emil), 'f2000000-0000-0000-0000-000000000001')$$,
  '22023', 'ENROLLMENT_MOVE_PATH_MISMATCH', 'work is never lost when the paths differ'
);

select public.copy_learning_path(
  'b1030000-0000-0000-0000-000000000001', 'f2000000-0000-0000-0000-000000000001');

select lives_ok(
  $$select public.move_enrollment((select id from emil), 'f2000000-0000-0000-0000-000000000001')$$,
  'an administrator can move a participant with attendance'
);
select lives_ok(
  $$select public.move_enrollment((select id from nora), 'f2000000-0000-0000-0000-000000000001')$$,
  'an administrator can move a participant with practice and submissions'
);
reset role;

select is(
  (select count(*) from public.activity_completions
   where enrollment_id in (select id from person)
     and course_run_id = 'f2000000-0000-0000-0000-000000000001'),
  (select completions from before_move), 'completions follow'
);
select is(
  (select count(*) from public.assignment_submissions
   where enrollment_id in (select id from person)
     and course_run_id = 'f2000000-0000-0000-0000-000000000001'),
  (select submissions from before_move), 'submissions follow'
);
select is(
  (select count(*) from public.practice_entries
   where enrollment_id in (select id from person)
     and course_run_id = 'f2000000-0000-0000-0000-000000000001'),
  (select entries from before_move), 'practice follows'
);
select is(
  (select percentage from public.enrollment_progress
   where enrollment_id = (select id from nora)),
  (select progress from before_move), 'progress is the same'
);
select is(
  (select count(*) from public.attendance_records as attendance
   join public.course_sessions as session on session.id = attendance.session_id
   where attendance.enrollment_id = (select id from emil)
     and session.course_run_id = 'f2000000-0000-0000-0000-000000000001'),
  (select attendance from before_move),
  'attendance follows, except full absence from a session that is yet to come'
);
select is(
  (select count(*)::integer from public.enrollments
   where course_run_id = 'b1030000-0000-0000-0000-000000000001'
     and profile_id in (select profile_id from person)
     and status = 'withdrawn'
     and moved_to_course_run_id = 'f2000000-0000-0000-0000-000000000001'),
  2, 'they are marked as moved on the old course'
);
select is(
  (select enrollment.course_run_id from public.messages as message
   join public.enrollments as enrollment on enrollment.id = message.enrollment_id
   where message.body = 'Hei'),
  'b1030000-0000-0000-0000-000000000001'::uuid,
  'the conversation stays with the old teacher'
);

set local role authenticated;
select throws_ok(
  $$select public.reopen_enrollment(
    (select id from public.enrollments
     where course_run_id = 'b1030000-0000-0000-0000-000000000001'
       and profile_id = (select profile_id from emil)), 'Test')$$,
  '23514', null, 'the marker cannot be reopened'
);
select lives_ok(
  $$select public.move_enrollment((select id from emil), 'b1030000-0000-0000-0000-000000000001')$$,
  'a participant can be moved back'
);
reset role;

select is(
  (select enrollment_id from public.messages where body = 'Hei'),
  (select id from emil), 'the conversation is back with the participant'
);
select is(
  (select count(*)::integer from public.enrollments
   where profile_id = (select profile_id from emil)
     and course_run_id in (
       'b1030000-0000-0000-0000-000000000001',
       'f2000000-0000-0000-0000-000000000001')),
  2, 'moving back leaves one active enrollment and one marker'
);
select throws_ok(
  $$update public.activity_completions set completed_at = now()
    where enrollment_id = (select id from emil)$$,
  '55000', 'ACTIVITY_COMPLETION_IS_IMMUTABLE',
  'history is still immutable afterwards'
);

select * from finish();
rollback;
