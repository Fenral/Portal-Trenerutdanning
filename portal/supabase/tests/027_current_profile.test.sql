begin;

select plan(5);

select ok(
  not has_function_privilege('anon', 'public.current_profile()', 'EXECUTE'),
  'anonymous callers cannot ask who they are'
);

insert into auth.users (id, email, email_confirmed_at)
values
  ('28000000-0000-0000-0000-000000000001', 'cp-admin@example.invalid', now()),
  ('28000000-0000-0000-0000-000000000002', 'cp-teacher@example.invalid', now()),
  ('28000000-0000-0000-0000-000000000003', 'cp-student@example.invalid', now());

insert into public.profiles (id, display_name, normalized_email)
values
  ('18000000-0000-0000-0000-000000000001', 'Profil Administrator', 'cp-admin@example.invalid'),
  ('18000000-0000-0000-0000-000000000002', 'Profil Laerer', 'cp-teacher@example.invalid'),
  ('18000000-0000-0000-0000-000000000003', 'Profil Student', 'cp-student@example.invalid');

insert into public.user_accounts (user_id, profile_id, normalized_email)
values
  ('28000000-0000-0000-0000-000000000001', '18000000-0000-0000-0000-000000000001', 'cp-admin@example.invalid'),
  ('28000000-0000-0000-0000-000000000002', '18000000-0000-0000-0000-000000000002', 'cp-teacher@example.invalid'),
  ('28000000-0000-0000-0000-000000000003', '18000000-0000-0000-0000-000000000003', 'cp-student@example.invalid');

insert into public.role_assignments (profile_id, role, granted_by)
values (
  '18000000-0000-0000-0000-000000000001',
  'administrator',
  '18000000-0000-0000-0000-000000000001'
);

-- Studenten: én rad, sin egen.
set local role authenticated;
set local request.jwt.claim.sub = '28000000-0000-0000-0000-000000000003';

select is(
  (select profile_id from public.current_profile()),
  '18000000-0000-0000-0000-000000000003'::uuid,
  'a student is told their own profile id'
);

select is(
  (select count(*)::integer from public.current_profile()),
  1,
  'exactly one row, never a list to pick from'
);

-- Administratoren: ser MANGE profiler gjennom RLS, men er fortsatt seg selv.
-- Dette er hele poenget: `profiles ... limit 1` ga her en tilfeldig annen.
set local request.jwt.claim.sub = '28000000-0000-0000-0000-000000000001';

select cmp_ok(
  (select count(*)::integer from public.profiles),
  '>',
  1,
  'the administrator can read more than one profile row'
);

select is(
  (select profile_id from public.current_profile()),
  '18000000-0000-0000-0000-000000000001'::uuid,
  'the administrator is still told their own profile id'
);

select * from finish();

rollback;
