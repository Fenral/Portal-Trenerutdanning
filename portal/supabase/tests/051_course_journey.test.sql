begin;

select plan(47);

-- To kurs på Trener 3 som ikke er over: Emil flyttes fra det gamle til det nye.
update public.course_runs set ends_on = current_date + 60
where id = 'b1030000-0000-0000-0000-000000000001';
insert into public.course_runs
  (id, template_id, title, start_year, starts_on, ends_on, location_name, status)
values (
  'f5000000-0000-0000-0000-000000000001',
  'a1000000-0000-0000-0000-000000000003', 'Trener 3 · neste',
  extract(year from current_date), current_date + 10, current_date + 200,
  'Losby GK', 'active'
);
insert into public.course_sessions
  (id, course_run_id, title, starts_at, ends_at, sort_order, location_text)
select ('f5100000-0000-0000-0000-00000000000' || n)::uuid,
  'f5000000-0000-0000-0000-000000000001', 'Samling ' || n,
  (current_date + 10 * n + time '09:00') at time zone 'Europe/Oslo',
  (current_date + 10 * n + case when n = 1 then 2 else 0 end + time '16:00')
    at time zone 'Europe/Oslo', n,
  case when n = 3 then 'Haga GK' else 'Losby GK' end
from generate_series(1, 6) as n;
create temp table emil as
select enrollment.id, enrollment.profile_id
from public.enrollments as enrollment
join public.profiles as profile on profile.id = enrollment.profile_id
where profile.display_name = 'Emil Berg'
  and enrollment.course_run_id = 'b1030000-0000-0000-0000-000000000001';
-- Liv er kurslærer på det gamle kurset og har mobilnummer.
update public.profiles set phone = '912 34 567'
where id = 'c0000000-0000-0000-0000-000000000004';
create temp view mail as
select payload ->> 'template' as template, payload
from public.outbox_events where event_type = 'notification.email';
grant select on emil, mail to authenticated;
grant select on public.outbox_events to authenticated;
create policy outbox_test on public.outbox_events for select to authenticated using (true);

set local role authenticated;

-- Kontaktinfo -------------------------------------------------------------
select set_config('request.jwt.claims',
  '{"sub":"d0000000-0000-0000-0000-000000000006","role":"authenticated"}', true);
select is(
  (select phone from public.list_course_teachers('b1030000-0000-0000-0000-000000000001')
   where display_name = 'Liv Trener 3'),
  '912 34 567', 'a participant sees the phone of the teacher on the course'
);
select is(
  (select email from public.list_course_teachers('b1030000-0000-0000-0000-000000000001')
   where display_name = 'Liv Trener 3'),
  'lead.t3@nivaa.invalid', 'and the e-mail'
);
select is_empty(
  $$select 1 from public.list_course_teachers('b1020000-0000-0000-0000-000000000001')$$,
  'but not the teachers on a course hen is not on'
);
select throws_ok(
  $$select public.set_own_phone('900 00 000')$$,
  '42501', 'PHONE_FORBIDDEN', 'a participant cannot use the teacher setting'
);
select set_config('request.jwt.claims',
  '{"sub":"d0000000-0000-0000-0000-000000000004","role":"authenticated"}', true);
select throws_ok(
  $$select public.set_own_phone('ring meg')$$,
  '22023', 'PHONE_INVALID', 'a phone number has only digits'
);
select public.set_own_phone('+47 400 00 000');
select is(
  (select phone from public.list_course_teachers('b1030000-0000-0000-0000-000000000001')
   where display_name = 'Liv Trener 3'),
  '+47 400 00 000', 'the teacher changes the number the participants see'
);
select public.set_own_phone('');
select is(
  (select phone from public.list_course_teachers('b1030000-0000-0000-0000-000000000001')
   where display_name = 'Liv Trener 3'),
  null, 'and can remove it'
);

-- Undervisere -------------------------------------------------------------
create temp table old_session as
select id from public.course_sessions
where course_run_id = 'b1030000-0000-0000-0000-000000000001'
order by sort_order limit 1;
select lives_ok(
  $$insert into public.session_lecturers (course_session_id, name)
    select id, 'Per Putt' from old_session$$,
  'the teacher adds a lecturer with only a name'
);
select throws_ok(
  $$insert into public.session_lecturers (course_session_id, name, phone)
    select id, 'Kari Kort', '911 11 111' from old_session$$,
  '23514', null, 'contact info without a yes is refused'
);
select lives_ok(
  $$insert into public.session_lecturers
      (course_session_id, name, contact_consent, phone)
    select id, 'Kari Kort', true, '911 11 111' from old_session$$,
  'contact info with a yes is stored'
);
select throws_ok(
  $$insert into public.session_lecturers (course_session_id, name)
    values ('f5100000-0000-0000-0000-000000000001', 'Feil Kurs')$$,
  '42501', null, 'not on a course the teacher does not teach'
);
select set_config('request.jwt.claims',
  '{"sub":"d0000000-0000-0000-0000-000000000006","role":"authenticated"}', true);
select is(
  (select count(*)::integer from public.session_lecturers
   where course_session_id = (select id from old_session)),
  2, 'the participants see the lecturers'
);
select throws_ok(
  $$insert into public.session_lecturers (course_session_id, name)
    select id, 'Emil selv' from old_session$$,
  '42501', null, 'but cannot add any'
);
select is_empty(
  $$select 1 from public.session_lecturers
    where course_session_id = 'f5100000-0000-0000-0000-000000000001'$$,
  'and see nothing from other courses'
);

-- Presentasjon ------------------------------------------------------------
select set_config('request.jwt.claims',
  '{"sub":"d0000000-0000-0000-0000-000000000004","role":"authenticated"}', true);
select is_empty(
  $$select 1 from public.get_session_presentation((select id from old_session))$$,
  'no row means the standard link'
);
insert into public.course_session_presentations (course_session_id, url, is_visible)
select id, 'https://example.com/lysark', false from old_session;
select throws_ok(
  $$update public.course_session_presentations set url = 'http://example.com'$$,
  '23514', null, 'the link must be https'
);
select is(
  (select url from public.get_session_presentation((select id from old_session))),
  'https://example.com/lysark', 'the teacher sees the hidden link'
);
select set_config('request.jwt.claims',
  '{"sub":"d0000000-0000-0000-0000-000000000006","role":"authenticated"}', true);
select is(
  (select row(url, is_visible)::text
   from public.get_session_presentation((select id from old_session))),
  '(,f)', 'the participant only sees that it is hidden'
);
select is_empty(
  $$select 1 from public.course_session_presentations$$,
  'and cannot read the table'
);
select set_config('request.jwt.claims',
  '{"sub":"d0000000-0000-0000-0000-000000000004","role":"authenticated"}', true);
update public.course_session_presentations set is_visible = true;
select set_config('request.jwt.claims',
  '{"sub":"d0000000-0000-0000-0000-000000000006","role":"authenticated"}', true);
select is(
  (select url from public.get_session_presentation((select id from old_session))),
  'https://example.com/lysark', 'until the teacher shows it'
);

-- Timer -------------------------------------------------------------------
select throws_ok(
  $$select public.set_session_hours((select id from old_session), 21)$$,
  '42501', null, 'a participant cannot set the hours'
);
reset role;
delete from public.attendance_records
where session_id = (select id from old_session);
insert into public.attendance_records
  (enrollment_id, course_run_id, session_id, planned_minutes, present_minutes, recorded_by, reason)
select enrollment.id, enrollment.course_run_id, (select id from old_session), 420,
  case when enrollment.id = (select id from emil) then 240 else 420 end,
  'c0000000-0000-0000-0000-000000000004', 'Ført'
from public.enrollments as enrollment
where enrollment.course_run_id = 'b1030000-0000-0000-0000-000000000001'
  and enrollment.status = 'active';
set local role authenticated;
select set_config('request.jwt.claims',
  '{"sub":"d0000000-0000-0000-0000-000000000001","role":"authenticated"}', true);
select throws_ok(
  $$select public.set_session_hours((select id from old_session), 0)$$,
  '22023', 'COURSE_SESSION_HOURS_INVALID', 'zero hours is refused'
);
select public.set_session_hours((select id from old_session), 21);
select is(
  (select present_minutes from public.attendance_records
   where enrollment_id = (select id from emil)
     and session_id = (select id from old_session)),
  1080, 'three hours missing is still three hours missing'
);
select is(
  (select count(*)::integer from public.attendance_records
   where session_id = (select id from old_session)
     and enrollment_id <> (select id from emil)
     and (planned_minutes <> 1260 or present_minutes <> 1260)),
  0, 'whoever was there all the time still was'
);

-- Nytt kurs er aktivt -----------------------------------------------------
select public.create_course_run_with_sessions(
  'a1000000-0000-0000-0000-000000000003', 'Trener 3 · prøve', 2029::smallint,
  null, '2029-01-10', '2029-01-12',
  '[{"title":"Samling 1","startsAt":"2029-01-10T09:00:00+01:00","endsAt":"2029-01-12T16:00:00+01:00","plannedMinutes":1260}]'::jsonb,
  null, gen_random_uuid());
select is(
  (select run.status || ':' || session.planned_minutes
   from public.course_runs as run
   join public.course_sessions as session on session.course_run_id = run.id
   where run.title = 'Trener 3 · prøve'),
  'active:1260', 'a new course is active and keeps the hours'
);

-- Beskjed til kurslærer ---------------------------------------------------
reset role;
insert into public.role_assignments (profile_id, role, course_run_id, granted_by)
values
  ('c0000000-0000-0000-0000-000000000004', 'course_teacher',
   'f5000000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-000000000001'),
  ('c0000000-0000-0000-0000-000000000001', 'course_teacher',
   'f5000000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-000000000001');
select results_eq(
  $$select payload ->> 'recipientProfileId' from mail where template = 'teacher_assigned'$$,
  $$values ('c0000000-0000-0000-0000-000000000004')$$,
  'the new teacher gets one e-mail, and nobody gets one from themselves'
);
reset role;
insert into public.role_assignments (profile_id, role, course_run_id, granted_by)
values ('c0000000-0000-0000-0000-000000000004', 'course_lead',
  'f5000000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-000000000001');
select is(
  (select count(*)::integer from mail where template = 'teacher_assigned'),
  1, 'a second role on the same course gives no second e-mail'
);

set local role authenticated;

-- Beskjed til deltaker ved flytting ---------------------------------------
select public.copy_learning_path(
  'b1030000-0000-0000-0000-000000000001', 'f5000000-0000-0000-0000-000000000001');
select public.move_enrollment(
  (select id from emil), 'f5000000-0000-0000-0000-000000000001');
select results_eq(
  $$select payload ->> 'courseRunId', payload ->> 'enrollmentId'
    from mail where template = 'course_moved'$$,
  $$select 'f5000000-0000-0000-0000-000000000001', id::text from emil$$,
  'the one who is moved gets an e-mail about the new course'
);

-- Program følger med «Dupliser» -------------------------------------------
reset role;
delete from public.session_program_items
where course_session_id = (select id from old_session);
update public.course_sessions set
  starts_at = '2026-02-13 09:00+01', ends_at = '2026-02-15 16:00+01'
where id = (select id from old_session);
insert into public.session_program_items
  (course_session_id, day, start_time, end_time, title)
select id, '2026-02-13'::date, '09:00'::time, '10:00'::time, 'Velkommen' from old_session
union all
select id, '2026-02-15'::date, '09:00'::time, '10:00'::time, 'Oppsummering' from old_session;
set local role authenticated;
select is(
  public.copy_session_material(jsonb_build_array(
    jsonb_build_object('source', (select id from old_session),
      'target', 'f5100000-0000-0000-0000-000000000001'),
    jsonb_build_object('source', (select id from old_session),
      'target', 'f5100000-0000-0000-0000-000000000002'))),
  2, 'both sessions got a copy'
);
select results_eq(
  $$select title, day - current_date from public.session_program_items
    where course_session_id = 'f5100000-0000-0000-0000-000000000001' order by day$$,
  $$values ('Velkommen', 10), ('Oppsummering', 12)$$,
  'the program moves with the days'
);
select is(
  (select max(day) - current_date from public.session_program_items
   where course_session_id = 'f5100000-0000-0000-0000-000000000002'),
  20, 'on a shorter session the rest lands on the last day'
);
select is(
  (select url from public.course_session_presentations
   where course_session_id = 'f5100000-0000-0000-0000-000000000001'),
  'https://example.com/lysark', 'the presentation link comes along'
);
select public.copy_session_material(jsonb_build_array(jsonb_build_object(
  'source', (select id from old_session),
  'target', 'f5100000-0000-0000-0000-000000000001')));
select is(
  (select count(*)::integer from public.session_program_items
   where course_session_id = 'f5100000-0000-0000-0000-000000000001'),
  2, 'copying again does not double the program'
);

-- Rette navn og kurssted --------------------------------------------------
select set_config('request.jwt.claims',
  '{"sub":"d0000000-0000-0000-0000-000000000004","role":"authenticated"}', true);
select throws_ok(
  $$select public.update_course_run('f5000000-0000-0000-0000-000000000001', 'Nytt navn', 'Losby GK')$$,
  '42501', null, 'a teacher cannot rename a course'
);
select throws_ok(
  $$select public.cancel_course_run('f5000000-0000-0000-0000-000000000001')$$,
  '42501', null, 'or cancel it'
);
select set_config('request.jwt.claims',
  '{"sub":"d0000000-0000-0000-0000-000000000001","role":"authenticated"}', true);
select is(
  public.update_course_run('f5000000-0000-0000-0000-000000000001', 'Nytt navn', 'Losby GK'),
  false, 'a new name alone is not announced'
);
select is(
  public.update_course_run('f5000000-0000-0000-0000-000000000001', 'Nytt navn', 'Oslo GK', 'Ankerveien 127', 59.97, 10.66),
  true, 'a new place is'
);
select is(
  (select string_agg(location_text, ',' order by sort_order)
   from public.course_sessions
   where course_run_id = 'f5000000-0000-0000-0000-000000000001'),
  'Oslo GK,Oslo GK,Haga GK,Oslo GK,Oslo GK,Oslo GK',
  'the sessions at the old place follow, the one elsewhere stays'
);
select throws_ok(
  $$select public.update_course_run('f5000000-0000-0000-0000-000000000001', ' ', 'Oslo GK')$$,
  '22023', 'COURSE_RUN_INVALID', 'a course must have a name'
);
select throws_ok(
  $$select public.update_course_run('b1010000-0000-0000-0000-000000000001', 'Trener 1', null)$$,
  '22023', 'COURSE_RUN_INVALID', 'Trener 1 must have a place'
);

-- Avlyse ------------------------------------------------------------------
select throws_ok(
  $$select public.cancel_course_run('b1010000-0000-0000-0000-000000000001')$$,
  '22023', 'COURSE_RUN_ENDED', 'a course that is over cannot be cancelled'
);
select is(
  public.cancel_course_run('f5000000-0000-0000-0000-000000000001', 'For få påmeldte'),
  1, 'one participant was on the course'
);
select is(
  (select count(*)::integer from mail
   where template = 'course_cancelled' and payload ->> 'info' = 'For få påmeldte'),
  2, 'the participant and the other teacher get an e-mail'
);
select is(
  (select status || ':' || status_reason from public.enrollments
   where id = (select id from emil)),
  'withdrawn:Kurset er avlyst', 'the participant is marked with why'
);
select throws_ok(
  $$select public.reopen_enrollment((select id from emil), 'Angret')$$,
  '22023', 'COURSE_RUN_CANCELLED', 'nobody gets back in on a cancelled course'
);
select throws_ok(
  $$select public.cancel_course_run('f5000000-0000-0000-0000-000000000001')$$,
  '22023', 'COURSE_RUN_CANCELLED', 'it is cancelled once'
);
select lives_ok(
  $$select public.pick_up_enrollment((select id from emil), 'b1030000-0000-0000-0000-000000000001')$$,
  'the participant can be picked up on another course'
);

select * from finish();
rollback;
