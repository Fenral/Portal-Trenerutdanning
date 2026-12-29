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

select is(
  (select second_deadline from public.assignment_definitions
   where activity_id = 'a3200000-0000-0000-0000-000000000007'),
  '2027-04-15 23:59:00+02'::timestamptz,
  'the second attempt is prefilled two months later, also across summer time'
);
select is(
  (select array[deadline_on, next_review_on, third_deadline_on]
   from public.practice_definitions as practice
   join public.activities as activity on activity.id = practice.activity_id
   join public.learning_paths as path on path.id = activity.learning_path_id
   where path.course_run_id = 'b1030000-0000-0000-0000-000000000001'),
  array['2027-11-01', '2028-02-01', '2028-05-01']::date[],
  'practice on Trener 3 is prefilled from the November after the course ends'
);

update public.assignment_definitions set
  default_deadline = '2026-01-10 23:59+01',
  second_deadline = '2026-03-10 23:59+01',
  third_deadline = '2026-05-10 23:59+02'
where activity_id = (select activity_id from target);

create function pg_temp.attempt(at_time timestamptz) returns text
language sql as $$
  select state.attempt || case when state.exhausted then ' stopp' else '' end
  from target, lateral private.attempt_state(
    target.enrollment_id, target.activity_id, at_time) as state
$$;
select is(pg_temp.attempt('2026-01-01'), '1', 'before the first deadline');
select is(pg_temp.attempt('2026-02-01'), '2', 'a missed deadline uses one attempt');
select is(pg_temp.attempt('2026-04-01'), '3', 'two missed deadlines use two');
select is(pg_temp.attempt('2026-06-01'), '3 stopp', 'three missed deadlines are the end');

-- Leverte og ikke godkjente forsøk teller også, uansett om fristen er ute.
insert into public.assignment_submissions
  (enrollment_id, course_run_id, learning_path_id, activity_id, status,
   current_version_number)
select enrollment_id, course_run_id, learning_path_id, activity_id,
  'submitted', 1 from target;
insert into public.assignment_submission_versions
  (submission_id, version_number, submitted_by, submitted_at)
select submission.id, 1, target.profile_id, '2026-01-02'
from target join public.assignment_submissions as submission
  using (enrollment_id, activity_id);
select is(pg_temp.attempt('2026-02-01'), '1',
  'delivered work stays on its attempt while it waits for the teacher');
update public.assignment_submissions set status = 'revision_required'
where (enrollment_id, activity_id) in
  (select enrollment_id, activity_id from target);
select is(pg_temp.attempt('2026-01-03'), '2', 'not approved gives the next attempt');
insert into public.assignment_submission_versions
  (submission_id, version_number, submitted_by, submitted_at)
select submission.id, attempt.number, target.profile_id, attempt.at
from target join public.assignment_submissions as submission
  using (enrollment_id, activity_id)
cross join (values (2, '2026-01-04'::timestamptz), (3, '2026-01-05'))
  as attempt (number, at);
select is(pg_temp.attempt('2026-01-06'), '3 stopp',
  'three failed deliveries are the end, also before the last deadline');
select throws_ok(
  $$insert into public.assignment_submission_versions
      (submission_id, version_number, submitted_by, submitted_at)
    select submission.id, 4, target.profile_id, '2026-01-07'
    from target join public.assignment_submissions as submission
      using (enrollment_id, activity_id)$$,
  '55000', 'ATTEMPTS_EXHAUSTED', 'a fourth delivery is refused'
);

-- En annen eksamen uten leveringer brukes til å teste endring av frister.
create temp table other as
select enrollment.id as enrollment_id, target.activity_id
from target
join public.enrollments as enrollment
  on enrollment.course_run_id = target.course_run_id
  and enrollment.status = 'active' and enrollment.id <> target.enrollment_id
where not exists (
  select 1 from public.assignment_submissions as submission
  where submission.enrollment_id = enrollment.id
    and submission.activity_id = target.activity_id)
  and not exists (
    select 1 from public.activity_completions as completion
    where completion.enrollment_id = enrollment.id
      and completion.activity_id = target.activity_id)
order by enrollment.id limit 1;
grant select on other to authenticated;
select ok((select exhausted from other, lateral private.attempt_state(
  other.enrollment_id, other.activity_id)), 'the other participant missed all three');

set local role authenticated;
select set_config('request.jwt.claims',
  '{"sub":"d0000000-0000-0000-0000-000000000004","role":"authenticated"}', true);
select throws_ok(
  $$select public.set_attempt_deadlines(
    'b1030000-0000-0000-0000-000000000001', null, '[]')$$,
  '42501', 'ATTEMPT_DEADLINES_FORBIDDEN',
  'only the administrator sets the deadlines'
);
select throws_ok(
  $$select public.grant_assignment_deadline(
    (select enrollment_id from other), (select activity_id from other),
    now() + interval '30 days', 'Syk')$$,
  '55000', 'ATTEMPTS_EXHAUSTED',
  'the teacher cannot give a fourth attempt'
);

select set_config('request.jwt.claims',
  '{"sub":"d0000000-0000-0000-0000-000000000001","role":"authenticated"}', true);
select throws_ok(
  $$select public.set_attempt_deadlines(
    'b1030000-0000-0000-0000-000000000001', null,
    jsonb_build_array(jsonb_build_object(
      'activityId', (select activity_id from target),
      'dates', '["2030-03-01","2030-01-01","2030-05-01"]'::jsonb)))$$,
  '22023', 'ATTEMPT_DEADLINES_ORDER_INVALID', 'the dates must be in order'
);
select lives_ok(
  $$select public.set_attempt_deadlines(
    'b1030000-0000-0000-0000-000000000001', (select enrollment_id from other),
    jsonb_build_array(jsonb_build_object(
      'activityId', (select activity_id from other),
      'dates', '["2026-01-10","2026-03-10","2030-05-01"]'::jsonb)))$$,
  'the administrator moves the last deadline for one participant'
);
reset role;
select is(
  (select state.attempt || ' ' || state.exhausted::text
   from other, lateral private.attempt_state(
     other.enrollment_id, other.activity_id) as state),
  '3 false', 'the participant can use the last attempt'
);
select is(
  (select count(*)::integer from public.assignment_deadline_overrides
   where (enrollment_id, activity_id) in
     (select enrollment_id, activity_id from other)),
  1, 'only the changed date is stored for the participant'
);

set local role authenticated;
select public.set_attempt_deadlines(
  'b1030000-0000-0000-0000-000000000001', null,
  jsonb_build_array(jsonb_build_object(
    'activityId', (select activity_id from target),
    'dates', '["2030-01-01","2030-03-01","2030-04-01"]'::jsonb)));
reset role;
select is(
  (select array_agg((day at time zone 'Europe/Oslo')::date order by day)
   from other, lateral unnest(private.attempt_deadlines(
     other.enrollment_id, other.activity_id)) as day),
  array['2030-01-01', '2030-03-01', '2030-05-01']::date[],
  'a change for the course keeps the participant''s own date'
);

select set_config('request.jwt.claims', json_build_object(
  'sub', (select user_id from target), 'role', 'authenticated')::text, true);
set local role authenticated;
select is(
  (select count(distinct enrollment_id)::integer
   from public.list_enrollment_attempts(array[
     (select enrollment_id from target), (select enrollment_id from other)])),
  1, 'a participant sees only their own attempts'
);

select * from finish();
rollback;
