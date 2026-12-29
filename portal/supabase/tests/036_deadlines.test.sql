begin;

select plan(9);

create temp table target as
select enrollment.id as enrollment_id, definition.activity_id
from public.enrollments as enrollment
join public.learning_paths as path
  on path.course_run_id = enrollment.course_run_id
join public.activities as activity on activity.learning_path_id = path.id
join public.assignment_definitions as definition
  on definition.activity_id = activity.id
where enrollment.course_run_id = 'b1030000-0000-0000-0000-000000000001'
  and enrollment.status = 'active'
  and not exists (
    select 1 from public.assignment_submissions as submission
    where submission.enrollment_id = enrollment.id
      and submission.activity_id = activity.id
  )
limit 1;
create temp table submitted as
select enrollment_id, activity_id from public.assignment_submissions
where status = 'submitted' limit 1;
grant select on target, submitted to authenticated;

update public.practice_definitions
set deadline_on = '2026-11-01', next_review_on = '2027-02-01'
where activity_id in (
  select activity.id from public.activities as activity
  join public.learning_paths as path on path.id = activity.learning_path_id
  where path.course_run_id = 'b1030000-0000-0000-0000-000000000001');
insert into public.course_runs
  (id, template_id, title, start_year, starts_on, ends_on)
select 'f3000000-0000-0000-0000-000000000001', template_id, 'Trener 3 · nytt',
  extract(year from starts_on)::integer + 1,
  (starts_on + interval '1 year')::date + 17,
  (ends_on + interval '1 year')::date + 17
from public.course_runs where id = 'b1030000-0000-0000-0000-000000000001';

select ok(
  not has_function_privilege('anon',
    'public.grant_assignment_deadline(uuid, uuid, timestamptz, text)', 'EXECUTE'),
  'anon cannot grant deadlines'
);

select set_config('request.jwt.claims', json_build_object(
  'sub', (select account.user_id from public.user_accounts as account
    join public.enrollments as enrollment
      on enrollment.profile_id = account.profile_id
    where enrollment.id = (select enrollment_id from target)),
  'role', 'authenticated')::text, true);
set local role authenticated;
select throws_ok(
  $$select public.grant_assignment_deadline(
    (select enrollment_id from target), (select activity_id from target),
    now() + interval '30 days', 'Syk')$$,
  '42501', 'ASSIGNMENT_DEADLINE_FORBIDDEN',
  'a participant cannot extend a deadline'
);

select set_config('request.jwt.claims',
  '{"sub":"d0000000-0000-0000-0000-000000000004","role":"authenticated"}', true);
select throws_ok(
  $$select public.grant_assignment_deadline(
    (select enrollment_id from target), (select activity_id from target),
    now() + interval '30 days', 'Syk')$$,
  '42501', 'ASSESSMENT_REQUIRES_ADMINISTRATOR',
  'the course lead cannot extend a deadline'
);
select set_config('request.jwt.claims',
  '{"sub":"d0000000-0000-0000-0000-000000000001","role":"authenticated"}', true);
select lives_ok(
  $$select public.grant_assignment_deadline(
    (select enrollment_id from target), (select activity_id from target),
    now() + interval '30 days', 'Syk')$$,
  'the administrator can extend a deadline before anything is submitted'
);
select throws_ok(
  $$select public.grant_assignment_deadline(
    (select enrollment_id from target), (select activity_id from target),
    now() - interval '1 day', 'Syk')$$,
  '22023', 'ASSIGNMENT_DEADLINE_OVERRIDE_INVALID',
  'the new deadline must be in the future'
);
select throws_ok(
  $$select public.grant_assignment_deadline(
    (select enrollment_id from submitted), (select activity_id from submitted),
    now() + interval '30 days', 'Syk')$$,
  '55000', 'ASSIGNMENT_DEADLINE_STATE_INVALID',
  'submitted work gets its new deadline in the review'
);
reset role;
select ok(
  private.effective_assignment_deadline(
    (select enrollment_id from target), (select activity_id from target))
    > now() + interval '29 days',
  'the new deadline applies to the participant'
);

set local role authenticated;
select set_config('request.jwt.claims',
  '{"sub":"d0000000-0000-0000-0000-000000000001","role":"authenticated"}', true);
select public.copy_learning_path(
  'b1030000-0000-0000-0000-000000000001', 'f3000000-0000-0000-0000-000000000001');
reset role;
select is(
  (select distinct to_char(practice.deadline_on, 'YYYY-MM-DD')
   from public.practice_definitions as practice
   join public.activities as activity on activity.id = practice.activity_id
   join public.learning_paths as path on path.id = activity.learning_path_id
   where path.course_run_id = 'f3000000-0000-0000-0000-000000000001'),
  '2027-11-01', 'the practice deadline stays on 1 November'
);
select is(
  (select distinct to_char(practice.next_review_on, 'YYYY-MM-DD')
   from public.practice_definitions as practice
   join public.activities as activity on activity.id = practice.activity_id
   join public.learning_paths as path on path.id = activity.learning_path_id
   where path.course_run_id = 'f3000000-0000-0000-0000-000000000001'),
  '2028-02-01', 'the next review stays on 1 February'
);

select * from finish();
rollback;
