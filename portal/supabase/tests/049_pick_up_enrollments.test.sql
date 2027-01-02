begin;

select plan(29);

-- Trener 3 · 2026–2027 er over. Det nye kurset får kopi av løpet, men én
-- leksjon er byttet ut siden sist.
update public.course_runs set ends_on = '2026-12-20'
where id = 'b1030000-0000-0000-0000-000000000001';
insert into public.course_runs
  (id, template_id, title, start_year, starts_on, ends_on)
select new_run.id, source.template_id, new_run.title,
  extract(year from new_run.starts_on), new_run.starts_on, new_run.starts_on + 300
from public.course_runs as source
cross join (values
  ('f4800000-0000-0000-0000-000000000001'::uuid, 'Trener 3 · neste', '2028-01-10'::date),
  ('f4800000-0000-0000-0000-000000000002'::uuid, 'Trener 3 · uten løp', '2028-01-11'::date),
  ('f4800000-0000-0000-0000-000000000003'::uuid, 'Trener 3 · på grensen', '2029-12-20'::date),
  ('f4800000-0000-0000-0000-000000000004'::uuid, 'Trener 3 · for sent', '2029-12-21'::date)
) as new_run (id, title, starts_on)
where source.id = 'b1030000-0000-0000-0000-000000000001';
insert into public.course_sessions
  (course_run_id, title, starts_at, ends_at, sort_order)
select 'f4800000-0000-0000-0000-000000000001', 'Samling ' || n,
  '2028-01-10 09:00+01'::timestamptz + make_interval(months => n),
  '2028-01-10 16:00+01'::timestamptz + make_interval(months => n), n
from generate_series(1, 6) as n;

create temp table person as
select enrollment.id, enrollment.profile_id, profile.display_name as name
from public.enrollments as enrollment
join public.profiles as profile on profile.id = enrollment.profile_id
where profile.display_name in ('Emil Berg', 'Nora Nordmann')
  and enrollment.course_run_id = 'b1030000-0000-0000-0000-000000000001';
create temp table emil as select * from person where name = 'Emil Berg';
create temp table nora as select * from person where name = 'Nora Nordmann';
create temp table before_move as
select
  (select count(*) from public.activity_completions where enrollment_id = (select id from nora)) as completions,
  (select count(*) from public.practice_entries where enrollment_id = (select id from nora)) as entries,
  (select count(*) from public.attendance_records where enrollment_id = (select id from emil) and present_minutes > 0) as attendance;
grant select on person, emil, nora, before_move to authenticated;

set local role authenticated;
select set_config('request.jwt.claims',
  '{"sub":"d0000000-0000-0000-0000-000000000004","role":"authenticated"}', true);
select throws_ok(
  $$select * from public.list_unfinished_enrollments('f4800000-0000-0000-0000-000000000001')$$,
  '42501', 'UNFINISHED_ENROLLMENTS_FORBIDDEN', 'a teacher cannot list them'
);
select throws_ok(
  $$select public.pick_up_enrollment((select id from emil), 'f4800000-0000-0000-0000-000000000001')$$,
  '42501', 'ENROLLMENT_MOVE_FORBIDDEN', 'a teacher cannot pick anyone up'
);

select set_config('request.jwt.claims',
  '{"sub":"d0000000-0000-0000-0000-000000000001","role":"authenticated"}', true);
select public.withdraw_enrollment((select id from emil), 'Sluttet');
select is(
  (select quit from public.list_unfinished_enrollments('f4800000-0000-0000-0000-000000000001')
   where enrollment_id = (select id from emil)),
  true, 'the one who quit is listed, and marked'
);
select is(
  (select quit from public.list_unfinished_enrollments('f4800000-0000-0000-0000-000000000001')
   where enrollment_id = (select id from nora)),
  false, 'the one who is missing something is listed'
);
select is_empty(
  $$select 1 from public.list_unfinished_enrollments('b1030000-0000-0000-0000-000000000001')$$,
  'nobody is listed for an earlier course'
);
select is(
  (select bool_or(expired) from public.list_unfinished_enrollments('f4800000-0000-0000-0000-000000000003')),
  false, 'three years after the course ended is still valid'
);
select is(
  (select bool_and(expired) from public.list_unfinished_enrollments('f4800000-0000-0000-0000-000000000004')),
  true, 'the day after is too late'
);
select throws_ok(
  $$select public.pick_up_enrollment((select id from nora), 'f4800000-0000-0000-0000-000000000004')$$,
  '22023', 'ENROLLMENT_MOVE_EXPIRED', 'expired progress is stopped when picking up'
);
select throws_ok(
  $$select public.move_enrollment((select id from nora), 'f4800000-0000-0000-0000-000000000004')$$,
  '22023', 'ENROLLMENT_MOVE_EXPIRED', 'and when moving'
);
select throws_ok(
  $$select public.pick_up_enrollment((select id from nora), 'f4800000-0000-0000-0000-000000000002')$$,
  '22023', 'ENROLLMENT_MOVE_PATH_MISSING', 'the new course must have a learning path'
);
select throws_ok(
  $$select public.pick_up_enrollment((select id from nora), 'b1020000-0000-0000-0000-000000000002')$$,
  '22023', 'ENROLLMENT_MOVE_TARGET_INVALID', 'the level must be the same'
);

select public.copy_learning_path(
  'b1030000-0000-0000-0000-000000000001', 'f4800000-0000-0000-0000-000000000001');
reset role;

-- Leksjonen Nora har fullført, heter noe annet på det nye kurset. Et publisert
-- løp er låst, så sperren er av mens testen bytter den ut.
create temp table replaced as
select activity.title
from public.activity_completions as completion
join public.activities as activity on activity.id = completion.activity_id
where completion.enrollment_id = (select id from nora)
  and activity.activity_type = 'lesson'
  and not exists (
    select 1 from public.activity_completions as other
    where other.enrollment_id = (select id from emil)
      and other.activity_id = activity.id)
order by activity.id limit 1;
grant select on replaced to authenticated;
set local session_replication_role = replica;
update public.activities as activity set title = 'Helt ny leksjon'
from public.learning_paths as path
where path.id = activity.learning_path_id
  and path.course_run_id = 'f4800000-0000-0000-0000-000000000001'
  and activity.title = (select title from replaced);
set local session_replication_role = origin;

-- Nora er alt meldt på det nye kurset med påmeldingslista.
insert into public.enrollments (id, course_run_id, profile_id, status)
select 'f4800000-0000-0000-0000-0000000000e1',
  'f4800000-0000-0000-0000-000000000001', profile_id, 'active' from nora;
insert into public.enrollment_contacts (enrollment_id, contact_email)
values ('f4800000-0000-0000-0000-0000000000e1', 'klubb@nivaa.invalid');

-- Emil sluttet, men går alt på et annet kurs som ikke er over.
insert into public.enrollments (id, course_run_id, profile_id, status)
select 'f4800000-0000-0000-0000-0000000000e3',
  'f4800000-0000-0000-0000-000000000002', profile_id, 'active' from emil;
set local role authenticated;
select throws_ok(
  $$select public.pick_up_enrollment((select id from emil), 'f4800000-0000-0000-0000-000000000001')$$,
  '22023', 'ENROLLMENT_ALREADY_ACTIVE', 'one course at a time'
);
reset role;
delete from public.enrollments where id = 'f4800000-0000-0000-0000-0000000000e3';

set local role authenticated;
select is(
  public.pick_up_enrollment((select id from emil), 'f4800000-0000-0000-0000-000000000001'),
  '{}'::text[], 'the one who quit is picked up with everything'
);
select is(
  public.pick_up_enrollment((select id from nora), 'f4800000-0000-0000-0000-000000000001'),
  array[(select title from replaced)], 'what no longer exists is reported'
);
reset role;

select results_eq(
  $$select status::text, course_run_id from public.enrollments
    where id in (select id from person) group by 1, 2$$,
  $$values ('active', 'f4800000-0000-0000-0000-000000000001'::uuid)$$,
  'both are active on the new course'
);
select is(
  (select count(*) from public.attendance_records
   where enrollment_id = (select id from emil) and present_minutes > 0
     and course_run_id = 'f4800000-0000-0000-0000-000000000001'),
  (select attendance from before_move), 'attendance follows'
);
select is(
  (select count(*) from public.activity_completions
   where enrollment_id = (select id from nora)),
  (select completions - 1 from before_move), 'the rest of the completions follow'
);
select is(
  (select count(*) from public.practice_entries where enrollment_id = (select id from nora)),
  (select entries from before_move), 'practice follows'
);
select is(
  (select count(*)::integer from public.activity_completions as completion
   join public.enrollments as marker on marker.id = completion.enrollment_id
   where marker.profile_id = (select profile_id from nora)
     and marker.course_run_id = 'b1030000-0000-0000-0000-000000000001'
     and marker.status = 'withdrawn'),
  1, 'what has no place stays on the old course'
);
select is(
  (select count(*)::integer from public.enrollments
   where profile_id = (select profile_id from nora)
     and course_run_id = 'f4800000-0000-0000-0000-000000000001'),
  1, 'an enrollment without work is merged'
);
select is(
  (select contact_email from public.enrollment_contacts
   where enrollment_id = (select id from nora)),
  'klubb@nivaa.invalid', 'and the club contact is kept'
);

-- En frist som ble gitt på det gamle kurset, bruker ikke opp forsøk på det nye.
create temp table exam as
select activity.id, activity.learning_path_id
from public.activities as activity
join public.learning_paths as path on path.id = activity.learning_path_id
join public.assignment_definitions as definition on definition.activity_id = activity.id
where path.course_run_id = 'f4800000-0000-0000-0000-000000000001'
  and not exists (
    select 1 from public.assignment_submissions as submission
    where submission.activity_id = activity.id
      and submission.enrollment_id = (select id from emil))
order by activity.id limit 1;
grant select on exam to authenticated;
update public.assignment_definitions set default_deadline = '2028-06-01',
  second_deadline = '2028-08-01', third_deadline = '2028-10-01'
where activity_id = (select id from exam);
insert into public.assignment_deadline_overrides (
  enrollment_id, course_run_id, learning_path_id, activity_id, deadline,
  reason, granted_by, attempt_number)
select emil.id, 'f4800000-0000-0000-0000-000000000001', exam.learning_path_id,
  exam.id, '2026-11-01', 'Fra det gamle kurset', emil.profile_id, 1
from emil, exam;
create function pg_temp.state(at_time timestamptz) returns text
language sql as $$
  select concat_ws(' ', state.attempt, case when state.exhausted then 'stopp' end,
    case when state.failed then 'strøket' end)
  from emil, exam, lateral private.attempt_state(emil.id, exam.id, at_time) as state
$$;
select is(pg_temp.state('2028-02-01'), '1', 'the old deadline is ignored');
select is(pg_temp.state('2028-12-01'), '3 stopp',
  'three missed deadlines are not the same as failing three times');

insert into public.exam_results (enrollment_id, course_run_id, learning_path_id,
  activity_id, passed, comment, recorded_by, recorded_at)
select emil.id, 'f4800000-0000-0000-0000-000000000001', exam.learning_path_id,
  exam.id, false, 'Ikke bestått', private.current_profile_id(),
  '2028-02-01'::timestamptz + make_interval(days => n)
from emil, exam, generate_series(1, 2) as n;
select is(pg_temp.state('2028-02-10'), '3', 'two failed attempts leave one');
insert into public.exam_results (enrollment_id, course_run_id, learning_path_id,
  activity_id, passed, comment, recorded_by, recorded_at)
select emil.id, 'f4800000-0000-0000-0000-000000000001', exam.learning_path_id,
  exam.id, false, 'Ikke bestått', private.current_profile_id(), '2028-02-05'
from emil, exam;
set local role authenticated;
select is(
  (select failed from public.list_enrollment_attempts(array(select id from emil))
   where activity_id = (select id from exam)),
  true, 'the third one is marked'
);

-- Angre: alt er tilbake på det gamle kurset, også det som ble liggende igjen.
select lives_ok(
  $$select public.move_enrollment((select id from nora), 'b1030000-0000-0000-0000-000000000001')$$,
  'it can be undone with «Flytt til»'
);
reset role;
select is(
  (select count(*) from public.activity_completions
   where enrollment_id = (select id from nora)
     and course_run_id = 'b1030000-0000-0000-0000-000000000001'),
  (select completions from before_move), 'every completion is back'
);
-- Den som har begynt på det nye kurset, blir ikke slått sammen.
insert into public.enrollments (id, course_run_id, profile_id, status)
select 'f4800000-0000-0000-0000-0000000000e2',
  'f4800000-0000-0000-0000-000000000003', profile_id, 'active' from nora;
select set_config('request.jwt.claims',
  '{"sub":"d0000000-0000-0000-0000-000000000001","role":"authenticated"}', true);
set local role authenticated;
select public.copy_learning_path(
  'b1030000-0000-0000-0000-000000000001', 'f4800000-0000-0000-0000-000000000003');
reset role;
insert into public.activity_completions
  (enrollment_id, course_run_id, learning_path_id, activity_id, source,
   completed_by)
select 'f4800000-0000-0000-0000-0000000000e2', path.course_run_id, path.id,
  activity.id, 'student', (select profile_id from nora)
from public.activities as activity
join public.learning_paths as path on path.id = activity.learning_path_id
where path.course_run_id = 'f4800000-0000-0000-0000-000000000003'
  and activity.activity_type = 'lesson'
  and not exists (
    select 1 from public.activity_completions as other
    where other.enrollment_id = (select id from emil)
      and other.activity_id = activity.id)
order by activity.id limit 1;
grant select on replaced to authenticated;
set local role authenticated;
select throws_ok(
  $$select public.pick_up_enrollment((select id from nora), 'f4800000-0000-0000-0000-000000000003')$$,
  '22023', 'ENROLLMENT_MOVE_ALREADY_THERE', 'work on the new course is never overwritten'
);
select is(
  (select course_run_id from public.enrollments where id = (select id from nora)),
  'b1030000-0000-0000-0000-000000000001'::uuid, 'and nothing is moved'
);

select * from finish();
rollback;
