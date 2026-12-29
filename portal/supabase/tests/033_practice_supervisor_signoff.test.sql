-- Praksisen sendes til mentoren, som godkjenner den eller ikke. Administrator
-- kan avgjøre selv.

begin;

select plan(42);

select has_column(
  'public', 'practice_supervisor_links', 'submits_practice',
  'links know whether they send the practice on'
);
select ok(
  not has_function_privilege(
    'anon', 'public.request_practice_signoff(uuid, uuid, timestamptz)', 'EXECUTE'
  ),
  'anonymous callers cannot send a practice to the mentor'
);
select ok(
  not has_function_privilege(
    'authenticated', 'private.create_practice_submission(uuid, uuid, timestamptz)', 'EXECUTE'
  ),
  'nobody can submit on someone else''s behalf through the private function'
);

-- Testdata: administrator A, kurslærer T på kurset, deltaker S1 (med praksis)
-- og deltaker S2 på samme kurs.
insert into auth.users (id, email, email_confirmed_at)
values
  ('2d000000-0000-0000-0000-000000000001', 'sign-admin@example.invalid', now()),
  ('2d000000-0000-0000-0000-000000000002', 'sign-teacher@example.invalid', now()),
  ('2d000000-0000-0000-0000-000000000003', 'sign-student1@example.invalid', now()),
  ('2d000000-0000-0000-0000-000000000004', 'sign-student2@example.invalid', now());

insert into public.profiles (id, display_name, normalized_email, club_name)
values
  ('1d000000-0000-0000-0000-000000000001', 'Sup Admin', 'sign-admin@example.invalid', null),
  ('1d000000-0000-0000-0000-000000000002', 'Sup Laerer', 'sign-teacher@example.invalid', null),
  ('1d000000-0000-0000-0000-000000000003', 'Sup Student 1', 'sign-student1@example.invalid', 'Fana GK'),
  ('1d000000-0000-0000-0000-000000000004', 'Sup Student 2', 'sign-student2@example.invalid', null);

insert into public.user_accounts (user_id, profile_id, normalized_email, is_active)
values
  ('2d000000-0000-0000-0000-000000000001', '1d000000-0000-0000-0000-000000000001', 'sign-admin@example.invalid', true),
  ('2d000000-0000-0000-0000-000000000002', '1d000000-0000-0000-0000-000000000002', 'sign-teacher@example.invalid', true),
  ('2d000000-0000-0000-0000-000000000003', '1d000000-0000-0000-0000-000000000003', 'sign-student1@example.invalid', true),
  ('2d000000-0000-0000-0000-000000000004', '1d000000-0000-0000-0000-000000000004', 'sign-student2@example.invalid', true);

insert into public.course_templates (id, code, title, level)
values ('3d000000-0000-0000-0000-000000000001', 'SIGN1', 'Veilederkurs', 1);
insert into public.course_runs
  (id, template_id, title, start_year, starts_on, ends_on, status)
values (
  '4d000000-0000-0000-0000-000000000001',
  '3d000000-0000-0000-0000-000000000001',
  'Veilederkurs 2026', 2026, date '2026-01-10', date '2026-12-10', 'active'
);

insert into public.role_assignments (profile_id, role, course_template_id, course_run_id, granted_by)
values
  ('1d000000-0000-0000-0000-000000000001', 'administrator', null, null, '1d000000-0000-0000-0000-000000000001'),
  ('1d000000-0000-0000-0000-000000000002', 'course_teacher', null, '4d000000-0000-0000-0000-000000000001', '1d000000-0000-0000-0000-000000000001');

insert into public.enrollments (id, course_run_id, profile_id, status)
values
  ('5d000000-0000-0000-0000-000000000001', '4d000000-0000-0000-0000-000000000001', '1d000000-0000-0000-0000-000000000003', 'active'),
  ('5d000000-0000-0000-0000-000000000002', '4d000000-0000-0000-0000-000000000001', '1d000000-0000-0000-0000-000000000004', 'active');

insert into public.learning_paths (id, course_run_id, title, status, created_by)
values (
  '6d000000-0000-0000-0000-000000000001',
  '4d000000-0000-0000-0000-000000000001',
  'Veilederløp', 'draft', '1d000000-0000-0000-0000-000000000001'
);
insert into public.modules (id, learning_path_id, title, sort_order)
values ('7d000000-0000-0000-0000-000000000001', '6d000000-0000-0000-0000-000000000001', 'Praksis', 1);
insert into public.activities
  (id, learning_path_id, module_id, title, activity_type, completion_mode,
   required, weight, sort_order)
values (
  '8d000000-0000-0000-0000-000000000001',
  '6d000000-0000-0000-0000-000000000001',
  '7d000000-0000-0000-0000-000000000001',
  'Praksis i klubb', 'practice', 'practice_approved', true, 1, 1
);
insert into public.practice_definitions
  (activity_id, required_minutes, max_planning_minutes, approval_mode, created_by)
values (
  '8d000000-0000-0000-0000-000000000001', 60, 0, 'manual_review',
  '1d000000-0000-0000-0000-000000000001'
);
update public.learning_paths
set status = 'published',
    published_by = '1d000000-0000-0000-0000-000000000001',
    published_at = now()
where id = '6d000000-0000-0000-0000-000000000001';

insert into public.practice_entries
  (id, enrollment_id, course_run_id, learning_path_id, activity_id,
   occurred_on, minutes, category, description, idempotency_key, created_by)
values
  ('9d000000-0000-0000-0000-000000000001',
   '5d000000-0000-0000-0000-000000000001', '4d000000-0000-0000-0000-000000000001',
   '6d000000-0000-0000-0000-000000000001', '8d000000-0000-0000-0000-000000000001',
   current_date - 5, 30, 'delivery', 'Trente J13-gruppa', gen_random_uuid(),
   '1d000000-0000-0000-0000-000000000003'),
  ('9d000000-0000-0000-0000-000000000002',
   '5d000000-0000-0000-0000-000000000002', '4d000000-0000-0000-0000-000000000001',
   '6d000000-0000-0000-0000-000000000001', '8d000000-0000-0000-0000-000000000001',
   current_date - 5, 70, 'delivery', 'Annen deltakers økt', gen_random_uuid(),
   '1d000000-0000-0000-0000-000000000004');

create function pg_temp.act_as(suffix text) returns void language sql as $$
  select set_config('request.jwt.claim.sub',
    '2d000000-0000-0000-0000-00000000000' || suffix, true)
$$;
create function pg_temp.send(student text) returns uuid language sql as $$
  select (public.request_practice_signoff(
    ('5d000000-0000-0000-0000-00000000000' || student)::uuid,
    '8d000000-0000-0000-0000-000000000001', now() + interval '60 days'
  ) ->> 'linkId')::uuid
$$;
create function pg_temp.status(student text) returns jsonb language sql as $$
  select public.get_practice_supervisor_status(
    ('5d000000-0000-0000-0000-00000000000' || student)::uuid,
    '8d000000-0000-0000-0000-000000000001')
$$;
create function pg_temp.decide(student text, approved boolean, note text)
returns text language sql as $$
  select public.decide_practice_as_administrator(
    ('5d000000-0000-0000-0000-00000000000' || student)::uuid,
    '8d000000-0000-0000-0000-000000000001', approved, note) ->> 'status'
$$;
create function pg_temp.completed(student text) returns boolean language sql as $$
  select exists (
    select 1 from public.activity_completions as completion
    where completion.enrollment_id = ('5d000000-0000-0000-0000-00000000000' || student)::uuid
      and completion.activity_id = '8d000000-0000-0000-0000-000000000001'
      and private.activity_completion_is_active(completion.id))
$$;
create temp table sent (link uuid);
grant all on sent to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Deltaker S1 (30 av 60 minutter) og S2 (70 av 60 minutter).
-- ---------------------------------------------------------------------------
set local role authenticated;
select pg_temp.act_as('3');
select throws_ok(
  $$select pg_temp.send('1')$$, '22023', 'PRACTICE_MINUTES_MISSING:30',
  'the practice cannot be sent before the total is reached'
);
reset role;

insert into public.practice_entries
  (id, enrollment_id, course_run_id, learning_path_id, activity_id,
   occurred_on, minutes, category, description, idempotency_key, created_by)
values
  ('9d000000-0000-0000-0000-000000000003',
   '5d000000-0000-0000-0000-000000000001', '4d000000-0000-0000-0000-000000000001',
   '6d000000-0000-0000-0000-000000000001', '8d000000-0000-0000-0000-000000000001',
   current_date - 2, 40, 'delivery', 'Nybegynnerkurs', gen_random_uuid(),
   '1d000000-0000-0000-0000-000000000003');

set local role authenticated;
select pg_temp.act_as('3');
select throws_ok(
  $$select pg_temp.send('1')$$, '22023', 'PRACTICE_SUPERVISOR_MISSING',
  'the practice cannot be sent without a mentor'
);
select public.set_practice_supervisor(
  '5d000000-0000-0000-0000-000000000001', '8d000000-0000-0000-0000-000000000001',
  'Kari Mentor', 'kari@klubb.invalid'
);
insert into sent select pg_temp.send('1');
select is(pg_temp.status('1') ->> 'signoffPending', 'true',
  'the practice is with the mentor');
select is(pg_temp.send('1'), (select link from sent),
  'sending again reuses the same submission');
select pg_temp.act_as('4');
select throws_ok(
  $$select pg_temp.send('1')$$, '42501', 'PRACTICE_ACCESS_FORBIDDEN',
  'another student cannot send someone else''s practice'
);
reset role;

select throws_ok(
  $$select private.require_practice_log_open(
      '5d000000-0000-0000-0000-000000000001', '8d000000-0000-0000-0000-000000000001')$$,
  '55000', 'PRACTICE_LOG_LOCKED',
  'the log is locked while it is with the mentor'
);
select ok(not pg_temp.completed('1'),
  'the practice does not count before the mentor has answered');

-- ---------------------------------------------------------------------------
-- Mentoren svarer nei (tjenestenøkkelen).
-- ---------------------------------------------------------------------------
select set_config('request.jwt.claim.sub', '', true);
set local role service_role;
select public.set_practice_link_token((select link from sent), repeat('a', 64));
select is(
  public.get_practice_supervisor_view(repeat('a', 64)) ->> 'answer', null,
  'opening the page answers nothing'
);
select ok(
  not (public.get_practice_supervisor_view(repeat('a', 64))::text like '%sign-student1@%'),
  'the page does not expose the student''s address'
);
select throws_ok(
  $$select public.answer_practice_as_mentor(repeat('a', 64), 'Kari Mentor', false, ' ')$$,
  '22023', 'PRACTICE_REVIEW_COMMENT_REQUIRED',
  'a no needs a reason'
);
select is(
  public.answer_practice_as_mentor(
    repeat('a', 64), 'Kari Mentor', false, 'Økta 3. mars mangler') ->> 'status',
  'revision_required',
  'the mentor can say no'
);
select throws_ok(
  $$select public.answer_practice_as_mentor(repeat('a', 64), 'Kari Mentor', true, null)$$,
  '55000', 'PRACTICE_SUPERVISOR_ANSWERED',
  'a link can only be answered once'
);
reset role;

select ok(not pg_temp.completed('1'), 'a declined practice does not count');
select is(
  (select count(*)::int from public.outbox_events
    where payload ->> 'path' like '%8d000000-0000-0000-0000-000000000001%'
      or idempotency_key like '%practice:' || (
        select event.id::text
        from public.practice_submission_events as event
        join public.practice_submissions as submission on submission.id = event.submission_id
        where submission.enrollment_id = '5d000000-0000-0000-0000-000000000001'
          and event.event_type = 'revision_required')),
  1,
  'the student is told by email'
);
select lives_ok(
  $$select private.require_practice_log_open(
      '5d000000-0000-0000-0000-000000000001', '8d000000-0000-0000-0000-000000000001')$$,
  'the log opens again after a no'
);

set local role authenticated;
select pg_temp.act_as('3');
select is(
  pg_temp.status('1') -> 'decision' ->> 'comment', 'Økta 3. mars mangler',
  'the student sees what the mentor wrote'
);
delete from sent;
insert into sent select pg_temp.send('1');
reset role;

select set_config('request.jwt.claim.sub', '', true);
set local role service_role;
select public.set_practice_link_token((select link from sent), repeat('b', 64));
select is(
  public.get_practice_supervisor_view(repeat('b', 64)) ->> 'previousComment',
  'Økta 3. mars mangler',
  'the mentor sees what they wrote last time'
);
select is(
  public.answer_practice_as_mentor(repeat('b', 64), 'Kari Mentor', true, null) ->> 'status',
  'approved_manual',
  'the mentor can approve'
);
reset role;
select ok(pg_temp.completed('1'), 'an approved practice counts at once');

set local role authenticated;
select pg_temp.act_as('3');
select is(
  pg_temp.status('1') -> 'decision' ->> 'name', 'Kari Mentor',
  'the student sees who approved'
);
select throws_ok(
  $$select pg_temp.send('1')$$, '55000', 'PRACTICE_SUBMISSION_STATE_INVALID',
  'an approved practice cannot be sent again'
);

-- ---------------------------------------------------------------------------
-- Kurslæreren avgjør ikke. Administrator kan avgjøre alt.
-- ---------------------------------------------------------------------------
select pg_temp.act_as('2');
select throws_ok(
  $$select pg_temp.decide('1', false, 'Stemmer ikke')$$,
  '42501', 'PRACTICE_REVIEW_FORBIDDEN',
  'the course teacher cannot decide'
);
select throws_ok(
  $$select public.review_practice_submission(
      (select id from public.practice_submissions
        where enrollment_id = '5d000000-0000-0000-0000-000000000001'
        order by version_number desc limit 1),
      'spot_check_revoke', 'Stemmer ikke')$$,
  '42501', 'ASSESSMENT_REQUIRES_ADMINISTRATOR',
  'not even through the old function'
);
select pg_temp.act_as('3');
select throws_ok(
  $$select pg_temp.decide('1', true, null)$$,
  '42501', 'PRACTICE_REVIEW_FORBIDDEN',
  'the student cannot decide'
);
select pg_temp.act_as('1');
select throws_ok(
  $$select pg_temp.decide('1', false, null)$$,
  '22023', 'PRACTICE_REVIEW_COMMENT_REQUIRED',
  'the administrator must say why'
);
select is(pg_temp.decide('1', false, 'Mentoren tok kontakt'), 'revision_required',
  'the administrator can set an approved practice back');
reset role;
select ok(not pg_temp.completed('1'), 'then it no longer counts');

-- S2: mentoren svarer ikke, og administrator godkjenner.
set local role authenticated;
select pg_temp.act_as('4');
select public.set_practice_supervisor(
  '5d000000-0000-0000-0000-000000000002', '8d000000-0000-0000-0000-000000000001',
  'Ola Mentor', 'ola@klubb.invalid'
);
select pg_temp.send('2');
select is(
  public.revoke_practice_supervisor_link(
    '5d000000-0000-0000-0000-000000000002', '8d000000-0000-0000-0000-000000000001'),
  1,
  'the student can take the practice back'
);
delete from sent;
insert into sent select pg_temp.send('2');
select pg_temp.act_as('1');

-- Mentorbytte mens praksisen ligger til godkjenning.
create temp table swapped as
select public.set_practice_supervisor(
  '5d000000-0000-0000-0000-000000000002', '8d000000-0000-0000-0000-000000000001',
  'Nina Mentor', 'nina@klubb.invalid') as signoff;
grant select on swapped to service_role;
select is((select signoff ->> 'supervisorEmail' from swapped), 'nina@klubb.invalid',
  'a new mentor gets the practice that was waiting');
select is(pg_temp.status('2') ->> 'signoffPending', 'true',
  'the student does not have to send it again');
select is(
  public.set_practice_supervisor(
    '5d000000-0000-0000-0000-000000000002', '8d000000-0000-0000-0000-000000000001',
    'Nina Mentor', 'nina@klubb.invalid'),
  null, 'saving the same mentor sends nothing');
select set_config('request.jwt.claim.sub', '', true);
set local role service_role;
select throws_ok(
  $$select public.set_practice_link_token((select link from sent), repeat('c', 64))$$,
  '22023', 'PRACTICE_SUPERVISOR_LINK_INVALID', 'the old link is closed');
select public.set_practice_link_token(
  (select (signoff ->> 'linkId')::uuid from swapped), repeat('e', 64));
select is(
  public.get_practice_supervisor_view(repeat('e', 64)) ->> 'supervisorName',
  'Nina Mentor', 'the new mentor can open it');
set local role authenticated;
select pg_temp.act_as('1');
select is(pg_temp.decide('2', true, null), 'approved_manual',
  'the administrator can approve when the mentor does not answer');
select is(pg_temp.status('2') -> 'decision' ->> 'byMentor', 'false',
  'and it shows that it was not the mentor');
reset role;
select ok(pg_temp.completed('2'), 'then it counts');
select set_config('request.jwt.claim.sub', '', true);
set local role service_role;
select throws_ok(
  $$select public.set_practice_link_token((select link from sent), repeat('d', 64))$$,
  '22023', 'PRACTICE_SUPERVISOR_LINK_INVALID',
  'the mentor cannot answer afterwards'
);
reset role;

-- Automatisk godkjenning etter en frist finnes fortsatt i databasen for kurs
-- som er satt opp slik. Ingen kurs er det i dag.
update public.practice_definitions
set approval_mode = 'auto_approve', auto_delay_hours = 24
where activity_id = '8d000000-0000-0000-0000-000000000001';
select private.create_practice_submission(
  '5d000000-0000-0000-0000-000000000001', '8d000000-0000-0000-0000-000000000001');
select is(
  public.process_due_practice_submissions(now() + interval '23 hours'), 0,
  'nothing is approved before the delay has passed'
);
select is(
  public.process_due_practice_submissions(now() + interval '25 hours'), 1,
  'a due submission is approved once'
);

select finish();

rollback;
