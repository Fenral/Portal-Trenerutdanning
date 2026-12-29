begin;

select plan(27);

create temp table person as
select enrollment.id, profile.display_name, enrollment.profile_id
from public.enrollments as enrollment
join public.profiles as profile on profile.id = enrollment.profile_id
where enrollment.course_run_id = 'b1030000-0000-0000-0000-000000000001';
grant select on person to authenticated;
create temp table lesson as
select activity.id, activity.content_item_id,
  binding.content_revision_id
from public.activities as activity
join public.learning_paths as path on path.id = activity.learning_path_id
left join public.course_content_bindings as binding
  on binding.course_run_id = path.course_run_id
  and binding.content_item_id = activity.content_item_id
where path.course_run_id = 'b1030000-0000-0000-0000-000000000001'
  and activity.title = 'Ballfluktslover og balltreff';
grant select on lesson to authenticated;
-- Eva har tre krav gjort, men ikke denne modulen, så den kan godkjennes, underkjennes og tas igjen.
create temp table eva as select * from person where display_name = 'Eva Lunde';
grant select on eva to authenticated;

-- Kurslærerlista.
select ok(
  exists (
    select 1 from public.instructor_levels as entry
    join public.user_accounts as account on account.profile_id = entry.profile_id
    where account.user_id = 'd0000000-0000-0000-0000-000000000002' and entry.level = 1
  ), 'a teacher with a role on the whole level is listed'
);
select ok(
  not has_function_privilege('anon', 'public.set_instructor_levels(uuid, smallint[])', 'EXECUTE')
  and not has_function_privilege('anon', 'public.grant_course_teachers(uuid, uuid[])', 'EXECUTE')
  and not has_function_privilege('anon', 'public.get_completion_matrix(uuid[])', 'EXECUTE')
  and not has_function_privilege('anon', 'public.set_pensum_approval(uuid, uuid[], boolean, text)', 'EXECUTE')
  and not has_function_privilege('anon', 'public.clear_attendance_completion_override(uuid)', 'EXECUTE'),
  'anon cannot run the administrator functions'
);

set local role authenticated;
select set_config('request.jwt.claims',
  '{"sub":"d0000000-0000-0000-0000-000000000004","role":"authenticated"}', true);
select is(
  (select count(*)::integer from public.instructor_levels), 0,
  'a course lead does not see the list'
);
select throws_ok(
  $$select public.set_instructor_levels((select profile_id from eva), '{1}')$$,
  '42501', 'INSTRUCTOR_LEVELS_FORBIDDEN', 'a course lead cannot change the list'
);
select throws_ok(
  $$select public.grant_course_teachers('b1010000-0000-0000-0000-000000000002', array[(select profile_id from eva)])$$,
  '42501', 'ROLE_GRANT_FORBIDDEN', 'a course lead cannot staff a course'
);
select throws_ok(
  $$select public.get_completion_matrix(array['b1030000-0000-0000-0000-000000000001'::uuid])$$,
  '42501', 'COMPLETION_MATRIX_FORBIDDEN', 'the report is for the administrator'
);
select throws_ok(
  $$select public.set_pensum_approval((select id from eva), array[(select id from lesson)], true)$$,
  '42501', 'PENSUM_APPROVAL_FORBIDDEN', 'a course lead cannot approve reading'
);
select throws_ok(
  $$select public.clear_attendance_completion_override((select id from eva))$$,
  '42501', 'COMPLETION_OVERRIDE_ADMIN_ONLY', 'a course lead cannot remove an approval'
);

select set_config('request.jwt.claims',
  '{"sub":"d0000000-0000-0000-0000-000000000001","role":"authenticated"}', true);
select lives_ok(
  $$select public.set_instructor_levels((select profile_id from eva), '{1,3}')$$,
  'one person can teach several levels'
);
select is(
  (select array_agg(level::integer order by level) from public.instructor_levels
   where profile_id = (select profile_id from eva)), array[1, 3], 'both levels are stored'
);
select throws_ok(
  $$select public.set_instructor_levels((select profile_id from eva), '{4}')$$,
  '22023', 'INSTRUCTOR_LEVELS_INVALID', 'only level 1 to 3'
);
select lives_ok(
  $$select public.set_instructor_levels((select profile_id from eva), '{}')$$,
  'a person can be taken off the list'
);
select lives_ok(
  $$select public.grant_course_teachers('b1010000-0000-0000-0000-000000000002',
    (select array_agg(profile_id) from person where display_name in ('Eva Lunde', 'Ida Strand')))$$,
  'a course can get several teachers at once'
);
select is(
  (select count(*)::integer from public.role_assignments
   where course_run_id = 'b1010000-0000-0000-0000-000000000002'
     and role = 'course_teacher' and revoked_at is null
     and profile_id in (select profile_id from person where display_name in ('Eva Lunde', 'Ida Strand'))),
  2, 'both have access to that course'
);
select is(
  (select count(*)::integer from public.instructor_levels
   where level = 1 and profile_id in (
     select profile_id from person where display_name in ('Eva Lunde', 'Ida Strand'))),
  2, 'and both are on the list for the level'
);

-- Godkjenne og underkjenne pensum.
select lives_ok(
  $$select public.set_pensum_approval((select id from eva), array[(select id from lesson)], true)$$,
  'the administrator approves reading'
);
select ok(
  (select participant -> 'completed' ? (select id::text from lesson)
   from jsonb_array_elements(
     public.get_completion_matrix(array['b1030000-0000-0000-0000-000000000001'::uuid])
       -> 0 -> 'participants') as participant
   where participant ->> 'enrollmentId' = (select id::text from eva)),
  'the report shows it as done'
);
select throws_ok(
  $$select public.set_pensum_approval((select id from eva), array[(select id from lesson)], false)$$,
  '22023', 'PENSUM_APPROVAL_REASON_REQUIRED', 'a rejection needs a reason'
);
select lives_ok(
  $$select public.set_pensum_approval((select id from eva), array[(select id from lesson)], false, 'Les på nytt')$$,
  'the administrator rejects reading'
);
select is(
  (select completed_required_count::integer from public.enrollment_progress
   where enrollment_id = (select id from eva)), 3, 'the progress follows'
);
select throws_ok(
  $$select public.set_pensum_approval((select id from eva), array[(
      select activity.id from public.activities as activity
      join public.learning_paths as path on path.id = activity.learning_path_id
      where path.course_run_id = 'b1030000-0000-0000-0000-000000000001'
        and activity.activity_type = 'practice' limit 1)], true)$$,
  '22023', 'PENSUM_APPROVAL_NOT_PENSUM', 'practice is not approved as reading'
);

-- Deltakeren tar den underkjente modulen på nytt.
select set_config('request.jwt.claims',
  '{"sub":"d0000000-0000-0000-0000-000000000023","role":"authenticated"}', true);
select lives_ok(
  $$select public.record_activity_completion((select id from eva), (select id from lesson),
    (select content_revision_id from lesson))$$, 'the participant reads it again'
);
select is(
  (select completed_required_count::integer from public.enrollment_progress
   where enrollment_id = (select id from eva)), 4, 'and it counts again'
);

-- Oppmøtet kan godkjennes og godkjenningen tas bort.
select set_config('request.jwt.claims',
  '{"sub":"d0000000-0000-0000-0000-000000000001","role":"authenticated"}', true);
select public.set_attendance_completion_override((select id from eva), 'Tok igjen samlingen');
select ok(
  (select (participant ->> 'attendanceMet')::boolean
   from jsonb_array_elements(
     public.get_completion_matrix(array['b1030000-0000-0000-0000-000000000001'::uuid])
       -> 0 -> 'participants') as participant
   where participant ->> 'enrollmentId' = (select id::text from eva)),
  'approved attendance counts in the report'
);
select public.clear_attendance_completion_override((select id from eva));
select is(
  (select count(*)::integer from public.completion_overrides
   where enrollment_id = (select id from eva)), 0, 'the approval is taken back'
);

-- Den som flyttes, får beskjedene for det nye kurset og ikke det gamle.
reset role;
insert into public.course_runs
  (id, template_id, title, start_year, starts_on, ends_on)
select 'f4500000-0000-0000-0000-000000000001', template_id, 'Trener 3 · nytt',
  2089, '2089-01-01', '2090-01-01'
from public.course_runs where id = 'b1030000-0000-0000-0000-000000000001';
set local role authenticated;
select public.copy_learning_path(
  'b1030000-0000-0000-0000-000000000001', 'f4500000-0000-0000-0000-000000000001');
insert into public.course_announcements
  (course_run_id, author_profile_id, author_name, title)
values ('f4500000-0000-0000-0000-000000000001', private.current_profile_id(),
  'Trenerutdanningen', 'Lagt ut før flyttingen');
select public.move_enrollment((select id from eva), 'f4500000-0000-0000-0000-000000000001');
reset role;
delete from public.outbox_events;
set local role authenticated;
insert into public.course_announcements
  (course_run_id, author_profile_id, author_name, title, contact_info)
select run_id, private.current_profile_id(), 'Trenerutdanningen', title, 'Ada, 900 00 000'
from (values
  ('b1030000-0000-0000-0000-000000000001'::uuid, 'Til gammelt kurs'),
  ('f4500000-0000-0000-0000-000000000001'::uuid, 'Til nytt kurs')) as post(run_id, title);
reset role;
select results_eq(
  $$select announcement.title from public.outbox_events as event
    join public.course_announcements as announcement
      on announcement.id = (event.payload ->> 'announcementId')::uuid
    where event.payload ->> 'enrollmentId' in (
      select enrollment.id::text from public.enrollments as enrollment
      where enrollment.profile_id = (select profile_id from eva))$$,
  array['Til nytt kurs'], 'the e-mail comes from the new course only'
);
set local role authenticated;
select set_config('request.jwt.claims',
  '{"sub":"d0000000-0000-0000-0000-000000000023","role":"authenticated"}', true);
select bag_eq(
  $$select title from public.course_announcements
    where title in ('Til gammelt kurs', 'Til nytt kurs', 'Lagt ut før flyttingen')$$,
  array['Til nytt kurs', 'Lagt ut før flyttingen'],
  'the board is the new course, also what was posted before the move'
);

select * from finish();
rollback;
