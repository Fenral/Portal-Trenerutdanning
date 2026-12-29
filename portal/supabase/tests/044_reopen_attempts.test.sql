-- Gyldig fravær og ekstra forsøk på eksamen.

begin;

select plan(19);

create temp table target as
select enrollment.id as enrollment_id, definition.activity_id,
  enrollment.course_run_id, activity.learning_path_id, enrollment.profile_id,
  (select account.user_id from public.user_accounts as account
   where account.profile_id = enrollment.profile_id) as user_id
from public.enrollments as enrollment
join public.learning_paths as path
  on path.course_run_id = enrollment.course_run_id
join public.activities as activity on activity.learning_path_id = path.id
join public.assignment_definitions as definition
  on definition.activity_id = activity.id
where enrollment.course_run_id = 'b1030000-0000-0000-0000-000000000001'
  and enrollment.status = 'active'
  and exists (select 1 from public.user_accounts as account
    where account.profile_id = enrollment.profile_id)
  and not exists (
    select 1 from public.assignment_submissions as submission
    where submission.enrollment_id = enrollment.id
      and submission.activity_id = activity.id)
  -- Den som alt har fullført, går aldri tom for forsøk. Id-ene er tilfeldige,
  -- så uten dette traff testen av og til en slik deltaker.
  and not exists (
    select 1 from public.activity_completions as completion
    where completion.enrollment_id = enrollment.id
      and completion.activity_id = activity.id)
order by enrollment.id, activity.id
limit 1;
grant select on target to authenticated;

update public.assignment_definitions set
  default_deadline = now() - interval '10 days',
  second_deadline = now() + interval '20 days',
  third_deadline = now() + interval '60 days'
where activity_id = (select activity_id from target);

create function pg_temp.state() returns text
language sql security definer as $$
  select state.attempt || case when state.exhausted then ' stopp' else '' end
  from target, lateral private.attempt_state(
    target.enrollment_id, target.activity_id) as state
$$;
create function pg_temp.reopen(days integer, kind text) returns void
language sql as $$
  select public.reopen_attempt(target.enrollment_id, target.activity_id,
    now() + make_interval(days => days), kind) from target
$$;
create function pg_temp.act_as(claim text) returns void language sql as $$
  select set_config('request.jwt.claims',
    json_build_object('sub', claim, 'role', 'authenticated')::text, true)
$$;
-- Egne tidspunkt: i én transaksjon ville resultatene fått samme.
create function pg_temp.fail() returns void language sql security definer as $$
  insert into public.exam_results (enrollment_id, course_run_id,
    learning_path_id, activity_id, passed, comment, recorded_by, recorded_at)
  select enrollment_id, course_run_id, learning_path_id, activity_id, false,
    'Ikke bestått', 'c0000000-0000-0000-0000-000000000001', clock_timestamp()
  from target
$$;

select is(pg_temp.state(), '2', 'the first deadline is missed');

set local role authenticated;
select pg_temp.act_as('d0000000-0000-0000-0000-000000000004');
select throws_ok($$select pg_temp.reopen(20, 'absence')$$, '42501',
  'ATTEMPT_REOPEN_FORBIDDEN', 'the course teacher cannot give an attempt back');
select pg_temp.act_as((select user_id::text from target));
select throws_ok($$select pg_temp.reopen(20, 'absence')$$, '42501',
  'ATTEMPT_REOPEN_FORBIDDEN', 'neither can the student');

select pg_temp.act_as('d0000000-0000-0000-0000-000000000001');
select throws_ok($$select pg_temp.reopen(-1, 'absence')$$, '22023',
  'ATTEMPT_REOPEN_INVALID', 'the new deadline must be ahead');
select throws_ok($$select pg_temp.reopen(20, 'extra')$$, '55000',
  'ATTEMPT_REOPEN_STATE_INVALID', 'an extra attempt only after all three');
select lives_ok($$select pg_temp.reopen(25, 'absence')$$,
  'the administrator registers a valid absence');
reset role;
select is(pg_temp.state(), '1', 'the missed attempt does not count');
select is(
  (select array_agg(round(extract(epoch from day - now()) / 86400)::integer order by day)
   from target, lateral unnest(private.attempt_deadlines(
     target.enrollment_id, target.activity_id)) as day),
  array[25, 55, 95],
  'the later deadlines move along when the new one passes them'
);
select is(
  (select count(*)::integer from public.outbox_events
   where payload ->> 'deadlineAt' is not null
     and idempotency_key like '%' || (
       select id::text from public.assignment_deadline_overrides
       where (enrollment_id, activity_id) in (select enrollment_id, activity_id from target)
         and attempt_number = 1) || '%'),
  1, 'the student is told about the new deadline'
);

-- Et resultat som ikke er bestått, kan også strykes.
set local role authenticated;
select pg_temp.act_as('d0000000-0000-0000-0000-000000000001');
select pg_temp.fail();
select is(pg_temp.state(), '2', 'a failed exam uses the attempt');
select is(
  (select reopened from target, lateral public.list_enrollment_attempts(
    array[target.enrollment_id]) as item where item.activity_id = target.activity_id),
  null, 'and the absence no longer shows');
select pg_temp.reopen(5, 'absence');
select is(pg_temp.state(), '1', 'until it is marked as absence');
select is(
  (select reopened from target, lateral public.list_enrollment_attempts(
    array[target.enrollment_id]) as item where item.activity_id = target.activity_id),
  'absence', 'the pages can show it');

-- Tre brukte forsøk er stopp, til administrator åpner et ekstra.
select pg_temp.fail();
select pg_temp.fail();
select pg_temp.fail();
select pg_temp.fail();
select is(pg_temp.state(), '3 stopp', 'three used attempts are the end');
select lives_ok($$select pg_temp.reopen(30, 'extra')$$,
  'the administrator opens an extra attempt');
select is(pg_temp.state(), '3', 'the student can deliver again');
select pg_temp.reopen(40, 'absence');
select is(pg_temp.state(), '2', 'an absence always gives back the last used one');
select pg_temp.fail();
select pg_temp.fail();
select is(pg_temp.state(), '3 stopp', 'and new failures count again');
reset role;
insert into public.activity_completions (enrollment_id, course_run_id,
  learning_path_id, activity_id, source, completed_by)
select enrollment_id, course_run_id, learning_path_id, activity_id, 'teacher',
  'c0000000-0000-0000-0000-000000000001' from target;
set local role authenticated;
select throws_ok($$select pg_temp.reopen(30, 'extra')$$, '55000',
  'ATTEMPT_REOPEN_STATE_INVALID', 'a passed exam needs no new attempt');
reset role;

select * from finish();
rollback;
