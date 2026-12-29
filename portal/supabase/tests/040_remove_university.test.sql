begin;

select plan(6);

-- Nora på Trener 3 har gjort alt unntatt samlingene, og har aldri hatt noe
-- registrert om universitetet.
create temp table nora as
select enrollment.id, enrollment.course_run_id, enrollment.profile_id
from public.enrollments as enrollment
join public.profiles as profile on profile.id = enrollment.profile_id
where profile.display_name = 'Nora Nordmann'
  and enrollment.course_run_id = 'b1030000-0000-0000-0000-000000000001';

insert into public.activity_completions (
  enrollment_id, course_run_id, learning_path_id, activity_id,
  content_item_id, content_revision_id, source, completed_by
)
select nora.id, nora.course_run_id, activity.learning_path_id, activity.id,
  activity.content_item_id, binding.content_revision_id, 'system',
  nora.profile_id
from nora
join public.learning_paths as path
  on path.course_run_id = nora.course_run_id and path.status = 'published'
join public.activities as activity
  on activity.learning_path_id = path.id and activity.required
left join public.course_content_bindings as binding
  on binding.course_run_id = nora.course_run_id
  and binding.content_item_id = activity.content_item_id
where not exists (
  select 1 from public.activity_completions as done
  where done.enrollment_id = nora.id and done.activity_id = activity.id
);

select hasnt_function(
  'public', 'set_university_completion', 'the university step is gone'
);
select ok(
  not has_table_privilege('authenticated', 'public.university_requirements', 'SELECT'),
  'the old university rows are not readable in the portal'
);
select is(
  private.course_completion_evaluation((select id from nora)) -> 'missing',
  '["attendance"]'::jsonb,
  'Trener 3 lacks only attendance, not the university'
);
select ok(
  not private.course_completion_evaluation((select id from nora))
    ? 'universityCompleted',
  'the evaluation no longer mentions the university'
);

insert into public.completion_overrides
  (enrollment_id, course_run_id, gate_code, reason, approved_by)
select nora.id, nora.course_run_id, 'attendance', 'Dokumentert gyldig fravær',
  'c0000000-0000-0000-0000-000000000001'
from nora;
select private.try_complete_enrollment((select id from nora));

select is(
  (select status::text from public.enrollments where id = (select id from nora)),
  'completed',
  'the course is completed without a university check'
);
select is(
  (select count(*)::integer from public.certificates
   where enrollment_id = (select id from nora)),
  1,
  'one diploma is issued'
);

select * from finish();
rollback;
