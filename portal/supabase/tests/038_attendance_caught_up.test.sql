begin;

select plan(5);

create temp table target as
select enrollment.id as enrollment_id, (
  select id from public.course_sessions
  where course_run_id = enrollment.course_run_id
    and is_required and session_type = 'regular'
  order by starts_at limit 1
) as session_id
from public.enrollments as enrollment
where enrollment.course_run_id = 'b1030000-0000-0000-0000-000000000001'
  and enrollment.status = 'active'
limit 1;
grant select on target to authenticated;

set local role authenticated;
select set_config('request.jwt.claims',
  '{"sub":"d0000000-0000-0000-0000-000000000004","role":"authenticated"}', true);
select lives_ok(
  $$select public.record_attendance(
    (select enrollment_id from target), (select session_id from target),
    420, 420, 'Registrert etter samling', null, 'Trener 3 · 2025–2026')$$,
  'the participant''s own teacher can record a session caught up elsewhere'
);
select throws_ok(
  $$select public.record_attendance(
    (select enrollment_id from target), (select session_id from target),
    420, 60, 'Registrert etter samling', null, 'Et annet kurs')$$,
  '22023', 'ATTENDANCE_RECORD_INVALID',
  'a session that is caught up counts in full'
);
reset role;
select is(
  (select caught_up_at from public.attendance_records
   where enrollment_id = (select enrollment_id from target)
     and session_id = (select session_id from target)),
  'Trener 3 · 2025–2026', 'the place is stored'
);

set local role authenticated;
select public.record_attendance(
  (select enrollment_id from target), (select session_id from target),
  420, 0, 'Registrert etter samling');
reset role;
select is(
  (select caught_up_at from public.attendance_records
   where enrollment_id = (select enrollment_id from target)
     and session_id = (select session_id from target)),
  null, 'recording absence again clears it'
);
select is(
  (select count(*)::integer from pg_proc where proname = 'record_attendance'),
  1, 'there is one version of the function'
);

select * from finish();
rollback;
