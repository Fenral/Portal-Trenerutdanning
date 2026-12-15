-- ADM-01: tildeling og fjerning av kursroller er administratorhandlinger med
-- revisjonsspor, ikke noe som må gjøres utenfor portalen.

begin;

select plan(12);

select has_function('public', 'grant_course_role', 'grant_course_role exists');
select has_function('public', 'revoke_course_role', 'revoke_course_role exists');

select ok(
  not has_function_privilege('anon', 'public.revoke_course_role(uuid)', 'EXECUTE'),
  'anonymous callers cannot revoke roles'
);

insert into auth.users (id, email, email_confirmed_at)
values
  ('2a000000-0000-0000-0000-000000000001', 'role-admin@example.invalid', now()),
  ('2a000000-0000-0000-0000-000000000002', 'role-teacher@example.invalid', now()),
  ('2a000000-0000-0000-0000-000000000003', 'role-student@example.invalid', now());

insert into public.profiles (id, display_name, normalized_email)
values
  ('1a000000-0000-0000-0000-000000000001', 'Rolle Admin', 'role-admin@example.invalid'),
  ('1a000000-0000-0000-0000-000000000002', 'Rolle Laerer', 'role-teacher@example.invalid'),
  ('1a000000-0000-0000-0000-000000000003', 'Rolle Student', 'role-student@example.invalid');

insert into public.user_accounts (user_id, profile_id, normalized_email, is_active)
values
  ('2a000000-0000-0000-0000-000000000001', '1a000000-0000-0000-0000-000000000001', 'role-admin@example.invalid', true),
  ('2a000000-0000-0000-0000-000000000002', '1a000000-0000-0000-0000-000000000002', 'role-teacher@example.invalid', true),
  ('2a000000-0000-0000-0000-000000000003', '1a000000-0000-0000-0000-000000000003', 'role-student@example.invalid', true);

insert into public.role_assignments (profile_id, role, granted_by)
values ('1a000000-0000-0000-0000-000000000001', 'administrator', '1a000000-0000-0000-0000-000000000001');

insert into public.course_templates (id, code, title, level)
values ('3a000000-0000-0000-0000-000000000001', 'ROLE1', 'Rollekurs', 1);

insert into public.course_runs
  (id, template_id, title, start_year, starts_on, ends_on, status)
values (
  '4a000000-0000-0000-0000-000000000001',
  '3a000000-0000-0000-0000-000000000001',
  'Rollekurs 2026', 2026, date '2026-01-10', date '2026-12-10', 'active'
);

-- En vanlig deltaker kan ikke dele ut kursroller.
set local role authenticated;
select set_config(
  'request.jwt.claim.sub', '2a000000-0000-0000-0000-000000000003', true
);
select throws_ok(
  $$select public.grant_course_role(
      '1a000000-0000-0000-0000-000000000002',
      '4a000000-0000-0000-0000-000000000001',
      'course_teacher')$$,
  '42501', 'ROLE_GRANT_FORBIDDEN',
  'a participant cannot grant course roles'
);

-- Administratoren kan.
select set_config(
  'request.jwt.claim.sub', '2a000000-0000-0000-0000-000000000001', true
);

select throws_ok(
  $$select public.grant_course_role(
      '1a000000-0000-0000-0000-000000000002',
      '4a000000-0000-0000-0000-000000000001',
      'administrator')$$,
  '22023', 'ROLE_GRANT_UNSUPPORTED_ROLE',
  'systemroller kan ikke deles ut fra kursflaten'
);

select lives_ok(
  $$select public.grant_course_role(
      '1a000000-0000-0000-0000-000000000002',
      '4a000000-0000-0000-0000-000000000001',
      'course_teacher')$$,
  'an administrator can grant a course teacher role'
);

reset role;

select is(
  (select count(*)::int from public.role_assignments
    where profile_id = '1a000000-0000-0000-0000-000000000002'
      and course_run_id = '4a000000-0000-0000-0000-000000000001'
      and revoked_at is null),
  1,
  'the role assignment is active'
);

select is(
  (select count(*)::int from public.audit_events
    where action = 'role.granted'
      and after_data ->> 'courseRunId' = '4a000000-0000-0000-0000-000000000001'),
  1,
  'ADM-01: granting writes an audit event with the course run'
);

-- Gjentatt tildeling skal ikke lage duplikater.
set local role authenticated;
select lives_ok(
  $$select public.grant_course_role(
      '1a000000-0000-0000-0000-000000000002',
      '4a000000-0000-0000-0000-000000000001',
      'course_teacher')$$,
  'granting an existing role is a no-op'
);
reset role;

select is(
  (select count(*)::int from public.role_assignments
    where profile_id = '1a000000-0000-0000-0000-000000000002'
      and course_run_id = '4a000000-0000-0000-0000-000000000001'
      and revoked_at is null),
  1,
  'no duplicate assignment is created'
);

-- Fjerning revokerer og logger.
set local role authenticated;
select lives_ok(
  $$select public.revoke_course_role(
      (select id from public.role_assignments
        where profile_id = '1a000000-0000-0000-0000-000000000002'
          and course_run_id = '4a000000-0000-0000-0000-000000000001'
          and revoked_at is null
        limit 1))$$,
  'an administrator can revoke a course role'
);
reset role;

select is(
  (select count(*)::int from public.role_assignments
    where profile_id = '1a000000-0000-0000-0000-000000000002'
      and course_run_id = '4a000000-0000-0000-0000-000000000001'
      and revoked_at is null),
  0,
  'the role is no longer active'
);

select finish();

rollback;
