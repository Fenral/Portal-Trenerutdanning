begin;
select plan(38);

create temp table person as
select enrollment.id, profile.display_name, enrollment.profile_id, profile.normalized_email
from public.enrollments as enrollment
join public.profiles as profile on profile.id = enrollment.profile_id
where enrollment.course_run_id = 'b1030000-0000-0000-0000-000000000001'
  and enrollment.status = 'active';
create temp table eva as select * from person where display_name = 'Eva Lunde';
create temp table meeting as
select id from public.course_sessions
where course_run_id = 'b1030000-0000-0000-0000-000000000001'
order by starts_at limit 1;
create temp table teacher as
select profile_id from public.user_accounts
where user_id = 'd0000000-0000-0000-0000-000000000004';
grant select on person, eva, meeting, teacher to authenticated;

select ok(
  not has_function_privilege('anon', 'public.set_session_contact(uuid, text)', 'EXECUTE')
  and not has_function_privilege('anon', 'public.register_signups(uuid, jsonb, uuid[], boolean)', 'EXECUTE')
  and not has_function_privilege('anon', 'public.send_welcome_email(uuid)', 'EXECUTE')
  and not has_function_privilege('anon', 'public.list_undelivered_emails()', 'EXECUTE')
  and not has_function_privilege('anon', 'public.resend_emails(uuid[])', 'EXECUTE')
  and not has_function_privilege('anon', 'public.get_course_onboarding(uuid)', 'EXECUTE')
  and not has_function_privilege('anon', 'public.delete_contact_info(uuid)', 'EXECUTE'),
  'anon cannot run any of it'
);

create temp table student_claims as
select jsonb_build_object('role', 'authenticated', 'sub', account.user_id)::text as claims
from public.user_accounts as account
join public.enrollments as enrollment on enrollment.profile_id = account.profile_id
where enrollment.course_run_id = 'b1030000-0000-0000-0000-000000000001'
  and enrollment.status = 'active' limit 1;
grant select on student_claims to authenticated;

set local role authenticated;
select set_config('request.jwt.claims',
  '{"sub":"d0000000-0000-0000-0000-000000000001","role":"authenticated"}', true);
select lives_ok(
  $$select public.set_session_contact((select id from meeting), '  Kari Kontakt, 900 00 000 ')$$,
  'the administrator stores the host club contact'
);
select is(
  (select contact from public.course_session_contacts where session_id = (select id from meeting)),
  'Kari Kontakt, 900 00 000', 'and reads it back'
);
select set_config('request.jwt.claims',
  '{"sub":"d0000000-0000-0000-0000-000000000004","role":"authenticated"}', true);
select is(
  (select count(*)::integer from public.course_session_contacts where session_id = (select id from meeting)),
  1, 'the course lead sees it'
);
select throws_ok(
  $$select public.set_session_contact((select id from meeting), 'Noe annet')$$,
  '42501', null, 'but cannot change it'
);
select throws_ok(
  $$select public.list_undelivered_emails()$$, '42501', 'EMAIL_ADMIN_ONLY',
  'e-mail status is for the administrator'
);
select throws_ok(
  $$select public.get_course_onboarding('b1030000-0000-0000-0000-000000000001')$$,
  '42501', 'EMAIL_ADMIN_ONLY', 'so is the login status'
);
select throws_ok(
  $$select public.delete_contact_info((select profile_id from eva))$$,
  '42501', 'CONTACT_DELETE_FORBIDDEN', 'and deleting contact information'
);
select set_config('request.jwt.claims', (select claims from student_claims), true);
select is(
  (select count(*)::integer from public.course_session_contacts), 0,
  'a participant never sees the contact'
);
select throws_ok(
  $$select * from public.enrollment_contacts$$, '42501', null,
  'nor who signed people up'
);

-- Påmelding.
select set_config('request.jwt.claims',
  '{"sub":"d0000000-0000-0000-0000-000000000001","role":"authenticated"}', true);
select lives_ok(
  $$select public.register_signups('b1030000-0000-0000-0000-000000000001',
    (select jsonb_agg(jsonb_build_object('email', normalized_email,
      'contactName', 'Klara Klubb', 'contactEmail', 'klara@klubb.example'))
     from person where display_name in ('Eva Lunde', 'Ida Strand')),
    (select array_agg(id) from person where display_name in ('Eva Lunde', 'Ida Strand')), true)$$,
  'new sign-ups are registered'
);
reset role;
select is(
  (select count(*)::integer from public.outbox_events where payload ->> 'template' = 'welcome'),
  2, 'each participant gets a welcome e-mail'
);
select is(
  (select count(*)::integer from public.outbox_events where payload ->> 'template' = 'welcome_contact'),
  1, 'the club contact gets one for both'
);
select ok(
  not exists (select 1 from public.outbox_events where payload::text like '%klara@klubb.example%'),
  'no address is kept in the queue'
);
update public.outbox_events set status = 'failed'
where payload ->> 'template' = 'welcome'
  and payload ->> 'enrollmentId' = (select id::text from eva);

set local role authenticated;
select is(
  (select count(*)::integer from public.list_undelivered_emails()), 1,
  'a failed e-mail is listed'
);
select is(
  (select contact_email || ' ' || welcome_outcome
   from public.get_course_onboarding('b1030000-0000-0000-0000-000000000001')
   where enrollment_id = (select id from eva)),
  'klara@klubb.example failed', 'and shows on the participant'
);
select lives_ok(
  $$select public.send_welcome_email((select id from eva))$$, 'it can be sent again'
);
select is(
  (select welcome_outcome from public.get_course_onboarding('b1030000-0000-0000-0000-000000000001')
   where enrollment_id = (select id from eva)),
  'queued', 'the newest one counts'
);

-- Flyttet samling: tavle og e-post, med ny tid og nytt sted.
reset role;
select private.announce_session_change('b1030000-0000-0000-0000-000000000001',
  (select profile_id from eva), 'Endret: Samling 1', 'Ny tid: 3. juni kl. 10. Nytt sted: Oslo GK.', null, true);
select is(
  (select count(*)::integer from public.course_announcements where title = 'Endret: Samling 1'),
  1, 'a change is on the board'
);
select is(
  (select count(*)::integer from public.outbox_events
   where payload ->> 'template' = 'session_change'
     and payload ->> 'info' = 'Ny tid: 3. juni kl. 10. Nytt sted: Oslo GK.'),
  (select count(*)::integer from person), 'and in an e-mail to every active participant'
);

-- Påminnelser.
update public.outbox_events set status = 'delivered', delivered_at = now() - interval '6 days'
where payload ->> 'template' = 'welcome';
insert into public.notification_deliveries (outbox_event_id, provider_message_id)
select id, 'test-' || id from public.outbox_events where payload ->> 'template' = 'welcome';
update public.course_runs set ends_on = greatest(starts_on, current_date + 30)
where id = 'b1030000-0000-0000-0000-000000000001';
update auth.users set last_sign_in_at = null where id in (
  select user_id from public.user_accounts
  where profile_id in (select profile_id from person where display_name in ('Eva Lunde', 'Ida Strand')));
create temp table noon as select (current_date + time '12:00') at time zone 'Europe/Oslo' as at;
select is(public.enqueue_login_reminders((select at from noon)), 0, 'no reminder before seven days');
select is(public.enqueue_login_reminders((select at from noon) + interval '2 days'), 2,
  'after seven days, those who never signed in are reminded');
select is(public.enqueue_login_reminders((select at from noon) + interval '3 days'), 0, 'once only');
select is(public.enqueue_login_reminders((select at from noon) + interval '2 days 12 hours'), 0, 'and never at night');
set local role authenticated;
select set_config('request.jwt.claims',
  '{"sub":"d0000000-0000-0000-0000-000000000004","role":"authenticated"}', true);
select throws_ok($$select public.send_reminders('[]')$$, '42501', 'EMAIL_ADMIN_ONLY',
  'only the administrator sends reminders');
select set_config('request.jwt.claims',
  '{"sub":"d0000000-0000-0000-0000-000000000001","role":"authenticated"}', true);
select is(
  public.send_reminders((select jsonb_agg(jsonb_build_object('enrollmentId', id, 'missing', 'Praksis')) from eva)),
  1, 'the administrator can remind one participant'
);
select is(
  public.send_reminders((select jsonb_agg(jsonb_build_object('enrollmentId', id, 'missing', 'Praksis')) from eva)),
  0, 'at most once a day'
);
reset role;
select is(
  (select payload ->> 'template' from public.outbox_events where idempotency_key like 'manual_reminder:%'),
  'login_reminder', 'who never signed in gets the link instead'
);

-- Slette kontaktinfo: fullføringen står.
update public.course_runs set ends_on = greatest(starts_on, current_date + 1)
where id = 'b1030000-0000-0000-0000-000000000001';
update public.profiles set phone = '900 11 222' where id = (select profile_id from eva);
set local role authenticated;
select throws_ok(
  $$select public.delete_contact_info((select profile_id from eva))$$,
  '22023', 'CONTACT_COURSE_NOT_ENDED', 'not while the course is running'
);
select throws_ok(
  $$select public.delete_contact_info((select profile_id from teacher))$$,
  '22023', 'CONTACT_HAS_ROLE', 'not for a teacher'
);
reset role;
update public.course_runs set starts_on = '2025-01-01', ends_on = '2025-12-01'
where id in (select course_run_id from public.enrollments where profile_id = (select profile_id from eva));
set local role authenticated;
select lives_ok(
  $$select public.delete_contact_info((select profile_id from eva))$$,
  'afterwards it can be deleted'
);
reset role;
select is(
  (select display_name || ' ' || coalesce(phone, '-') from public.profiles where id = (select profile_id from eva)),
  'Eva Lunde -', 'the name stays, the phone is gone'
);
select ok(
  (select normalized_email like '%@anonymisert.invalid' from public.profiles where id = (select profile_id from eva)),
  'the e-mail is gone'
);
select is(
  (select count(*)::integer from public.enrollment_contacts where enrollment_id = (select id from eva)),
  0, 'and the club contact'
);
select ok(
  exists (select 1 from public.enrollments where id = (select id from eva) and status = 'active'),
  'the course stays in the archive'
);
select ok(
  not exists (select 1 from public.user_accounts where profile_id = (select profile_id from eva) and is_active),
  'and the account is closed'
);
select ok(
  not exists (select 1 from auth.users where email = (select normalized_email from eva)),
  'no sign-in e-mail is left'
);
select ok(
  exists (select 1 from public.audit_events where action = 'person.contact_info_deleted'
    and entity_id = (select profile_id::text from eva)),
  'the deletion is logged'
);
select * from finish();
rollback;
