begin;

select plan(8);

-- Bygger på seed.sql: Trener 3 · 2026–2027 har et publisert læringsløp,
-- Trener 2 · 2027 har ingen. Ada Admin er administrator, Liv er kursleder.

select ok(
  not has_function_privilege('anon', 'public.copy_learning_path(uuid, uuid)', 'EXECUTE'),
  'anon cannot copy learning paths'
);

set local role authenticated;
select set_config(
  'request.jwt.claims',
  '{"sub":"d0000000-0000-0000-0000-000000000004","role":"authenticated"}',
  true
);

select throws_ok(
  $$select public.copy_learning_path(
    'b1030000-0000-0000-0000-000000000001',
    'b1020000-0000-0000-0000-000000000002'
  )$$,
  '42501',
  'LEARNING_PATH_COPY_FORBIDDEN',
  'a course lead cannot copy a learning path'
);

select set_config(
  'request.jwt.claims',
  '{"sub":"d0000000-0000-0000-0000-000000000001","role":"authenticated"}',
  true
);

select throws_ok(
  $$select public.copy_learning_path(
    'b1020000-0000-0000-0000-000000000002',
    'b1020000-0000-0000-0000-000000000001'
  )$$,
  '22023',
  'LEARNING_PATH_COPY_SOURCE_NOT_PUBLISHED',
  'the source course must have a published path'
);

select lives_ok(
  $$select public.copy_learning_path(
    'b1030000-0000-0000-0000-000000000001',
    'b1020000-0000-0000-0000-000000000002'
  )$$,
  'an administrator can copy a published path to a course without one'
);

reset role;

select is(
  (select status::text from public.learning_paths
   where course_run_id = 'b1020000-0000-0000-0000-000000000002'),
  'published',
  'the copy is published'
);

select is(
  (select count(*) from public.activities as activity
   join public.learning_paths as path on path.id = activity.learning_path_id
   where path.course_run_id = 'b1020000-0000-0000-0000-000000000002'),
  (select count(*) from public.activities as activity
   join public.learning_paths as path on path.id = activity.learning_path_id
   where path.course_run_id = 'b1030000-0000-0000-0000-000000000001'
     and path.status = 'published'),
  'every activity is copied'
);

select is(
  (select count(*) from public.activity_completions as completion
   join public.activities as activity on activity.id = completion.activity_id
   join public.learning_paths as path on path.id = activity.learning_path_id
   where path.course_run_id = 'b1020000-0000-0000-0000-000000000002'),
  0::bigint,
  'no completions follow the copy'
);

set local role authenticated;
select set_config(
  'request.jwt.claims',
  '{"sub":"d0000000-0000-0000-0000-000000000001","role":"authenticated"}',
  true
);

select throws_ok(
  $$select public.copy_learning_path(
    'b1030000-0000-0000-0000-000000000001',
    'b1020000-0000-0000-0000-000000000002'
  )$$,
  '22023',
  'LEARNING_PATH_COPY_TARGET_HAS_PATH',
  'a course that already has a path is left alone'
);

reset role;

select * from finish();
rollback;
