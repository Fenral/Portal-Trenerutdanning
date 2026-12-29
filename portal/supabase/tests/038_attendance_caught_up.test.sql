begin;

select plan(25);

-- Lise har Trener 2 · 2026. Marius går på Trener 2 · 2027.
create temp table target as
select
  (select id from public.enrollments
   where course_run_id = 'b1020000-0000-0000-0000-000000000002'
     and status = 'active' limit 1) as enrollment_id,
  (select id from public.course_sessions
   where course_run_id = 'b1020000-0000-0000-0000-000000000001'
   order by starts_at limit 1) as host_id,
  (select id from public.course_sessions
   where course_run_id = 'b1020000-0000-0000-0000-000000000002'
   order by starts_at limit 1) as own_id;
grant select on target to authenticated;

set local role authenticated;
select set_config('request.jwt.claims',
  '{"sub":"d0000000-0000-0000-0000-000000000003","role":"authenticated"}', true);

select is(
  (select count(*)::integer from public.search_catch_up_participants(
    (select host_id from target), 'ma')),
  0, 'the search needs three characters'
);
select results_eq(
  $$select enrollment_id, (sessions -> 0 ->> 'id')::uuid
    from public.search_catch_up_participants(
      (select host_id from target), 'marius')$$,
  $$select enrollment_id, own_id from target$$,
  'only the same level is found, with the matching session first'
);
select throws_ok(
  $$select public.record_attendance(
    (select enrollment_id from target), (select own_id from target),
    420, 420, 'Registrert etter samling')$$,
  '42501', 'ATTENDANCE_RECORD_FORBIDDEN',
  'the host teacher cannot otherwise record on the other course'
);
select throws_ok(
  $$select public.record_catch_up(
    (select own_id from target), (select enrollment_id from target),
    (select own_id from target))$$,
  '42501', 'CATCH_UP_FORBIDDEN', 'only on sessions the teacher holds'
);
select throws_ok(
  $$select public.record_catch_up(
    (select host_id from target), (select enrollment_id from target),
    (select host_id from target))$$,
  '22023', 'CATCH_UP_INVALID', 'the missed session belongs to the own course'
);
select lives_ok(
  $$select public.record_catch_up(
    (select host_id from target), (select enrollment_id from target),
    (select own_id from target))$$,
  'the teacher where the session is caught up records it'
);
select throws_ok(
  $$select public.record_catch_up(
    (select host_id from target), (select enrollment_id from target),
    (select own_id from target))$$,
  '22023', 'CATCH_UP_ALREADY_RECORDED', 'it is recorded once'
);
select results_eq(
  $$select enrollment_id, course_title from public.list_session_catch_ups(
    array[(select host_id from target)])$$,
  $$select enrollment_id, 'Trener 2 · 2027' from target$$,
  'the host teacher sees who caught up'
);
reset role;
select results_eq(
  $$select present_minutes = planned_minutes, caught_up_at,
      course_run_id = 'b1020000-0000-0000-0000-000000000002'
    from public.attendance_records
    where enrollment_id = (select enrollment_id from target)
      and session_id = (select own_id from target)$$,
  $$values (true, 'Trener 2 · 2026 · Samling 1', true)$$,
  'it counts in full on the participant''s own course'
);

-- Deltakerens egen kurslærer ser det samme og kan rette.
set local role authenticated;
select set_config('request.jwt.claims',
  '{"sub":"d0000000-0000-0000-0000-000000000001","role":"authenticated"}', true);
select results_eq(
  $$select is_host, recorded, host_title from public.list_session_catch_ups(
    array[(select own_id from target)])$$,
  $$values (false, true, 'Trener 2 · 2026 · Samling 1')$$,
  'the own teacher sees the same participant'
);
select lives_ok(
  $$select public.record_attendance(
    (select enrollment_id from target), (select own_id from target),
    420, 360, 'Registrert etter samling')$$,
  'the own teacher can correct it'
);
select set_config('request.jwt.claims',
  '{"sub":"d0000000-0000-0000-0000-000000000003","role":"authenticated"}', true);
select results_eq(
  $$select is_host, present_minutes from public.list_session_catch_ups(
    array[(select host_id from target)])$$,
  $$values (true, 360)$$,
  'the host teacher sees the correction'
);
select lives_ok(
  $$select public.record_attendance(
    (select enrollment_id from target), (select own_id from target),
    420, 420, 'Registrert etter samling')$$,
  'the host teacher can record after an agreement'
);
select is_empty(
  $$select * from public.list_catch_up_hosts((select own_id from target))$$,
  'the host teacher cannot list for a course they do not teach'
);

-- En student kan verken søke eller føre.
select set_config('request.jwt.claims',
  '{"sub":"d0000000-0000-0000-0000-000000000009","role":"authenticated"}', true);
select throws_ok(
  $$select * from public.search_catch_up_participants(
    (select host_id from target), 'marius')$$,
  '42501', 'CATCH_UP_FORBIDDEN', 'students cannot search'
);
select is_empty(
  $$select * from public.list_session_catch_ups(
    array[(select host_id from target)])$$,
  'students see no guests'
);
select throws_ok(
  $$select public.plan_catch_up(
    (select host_id from target), (select enrollment_id from target),
    (select own_id from target))$$,
  '42501', 'CATCH_UP_FORBIDDEN', 'students cannot make agreements'
);

select set_config('request.jwt.claims',
  '{"sub":"d0000000-0000-0000-0000-000000000003","role":"authenticated"}', true);
select lives_ok(
  $$select public.remove_catch_up(
    (select host_id from target), (select enrollment_id from target))$$,
  'the host teacher can undo a mistake'
);
select throws_ok(
  $$select public.remove_catch_up(
    (select host_id from target), (select enrollment_id from target))$$,
  '22023', 'CATCH_UP_NOT_REMOVABLE', 'there is nothing left to remove'
);

-- Avtalen kan også legges inn av deltakerens egen kurslærer, før samlingen.
select set_config('request.jwt.claims',
  '{"sub":"d0000000-0000-0000-0000-000000000001","role":"authenticated"}', true);
select ok(
  (select host_id from target) in (
    select session_id from public.list_catch_up_hosts(
      (select own_id from target))
  ),
  'the own teacher can choose the host session'
);
select lives_ok(
  $$select public.plan_catch_up(
    (select host_id from target), (select enrollment_id from target),
    (select own_id from target))$$,
  'the own teacher can make the agreement'
);
select set_config('request.jwt.claims',
  '{"sub":"d0000000-0000-0000-0000-000000000003","role":"authenticated"}', true);
select results_eq(
  $$select enrollment_id, recorded from public.list_session_catch_ups(
    array[(select host_id from target)])$$,
  $$select enrollment_id, false from target$$,
  'the participant is on the host list before anything is recorded'
);
select public.record_attendance(
  (select enrollment_id from target), (select own_id from target),
  420, 420, 'Registrert etter samling');

-- Flyttes deltakeren til kurset der samlingen ble tatt, er det vanlig oppmøte.
select set_config('request.jwt.claims',
  '{"sub":"d0000000-0000-0000-0000-000000000001","role":"authenticated"}', true);
select lives_ok(
  $$select public.move_enrollment(
    (select enrollment_id from target),
    'b1020000-0000-0000-0000-000000000001')$$,
  'the participant can be moved to the host course'
);
reset role;
select results_eq(
  $$select present_minutes = planned_minutes, caught_up_session_id is null
    from public.attendance_records
    where enrollment_id = (select enrollment_id from target)
      and session_id = (select host_id from target)$$,
  $$values (true, true)$$,
  'the attendance follows and is ordinary there'
);
select is_empty(
  $$select 1 from public.session_catch_ups
    where enrollment_id = (select enrollment_id from target)$$,
  'the agreement ends when the participant moves to the host course'
);

select * from finish();
rollback;
