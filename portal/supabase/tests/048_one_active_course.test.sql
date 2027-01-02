begin;

select plan(9);

-- Tre kurs som pågår, ett som er over, og ett som ikke er Trener 1–3.
insert into public.course_templates (id, code, title, level)
values ('f4800000-0000-0000-0000-0000000000e1', 'EU1', 'Etterutdanning', 1);
insert into public.course_runs
  (id, template_id, title, start_year, starts_on, ends_on)
select ('f4800000-0000-0000-0000-00000000000' || v.n)::uuid,
  coalesce(
    (select id from public.course_templates where code = v.code), null),
  v.title, 2089, v.starts_on::date, v.ends_on::date
from (values
  (1, 'T1', 'Trener 1 · A', '2089-01-01', '2089-09-01'),
  (2, 'T1', 'Trener 1 · B', '2089-01-01', '2089-09-01'),
  (3, 'T2', 'Trener 2 · C', '2089-01-01', '2089-09-01'),
  (4, 'T1', 'Trener 1 · over', '2021-01-01', '2021-09-01'),
  (5, 'EU1', 'Etterutdanning', '2089-01-01', '2089-09-01')
) as v (n, code, title, starts_on, ends_on);
insert into public.profiles (id, display_name, normalized_email)
values ('f4800000-0000-0000-0000-0000000000a1', 'Ola Testesen',
  'ola.ettkurs@nivaa.invalid');

create function pg_temp.enroll(n integer, next_status text default 'active')
returns void language sql as $$
  insert into public.enrollments (course_run_id, profile_id, status)
  values (('f4800000-0000-0000-0000-00000000000' || n)::uuid,
    'f4800000-0000-0000-0000-0000000000a1',
    next_status::public.enrollment_status);
$$;

select lives_ok('select pg_temp.enroll(4)', 'et kurs som er over, teller ikke');
select lives_ok('select pg_temp.enroll(1)', 'første kurs går fint');
select throws_ok('select pg_temp.enroll(2)', '22023',
  'ENROLLMENT_ALREADY_ACTIVE', 'ikke to kurs på samme nivå');
select throws_ok('select pg_temp.enroll(3)', '22023',
  'ENROLLMENT_ALREADY_ACTIVE', 'ikke to kurs på ulike nivåer');
select lives_ok('select pg_temp.enroll(5)', 'etterutdanning kan gå parallelt');
select lives_ok($$select pg_temp.enroll(3, 'withdrawn')$$,
  'en påmelding som ikke er aktiv, er lov');
select throws_ok(
  $$update public.enrollments set status = 'active'
    where course_run_id = 'f4800000-0000-0000-0000-000000000003'$$,
  '22023', 'ENROLLMENT_ALREADY_ACTIVE', 'kan ikke gjenåpnes ved siden av');
select lives_ok(
  $$update public.enrollments
    set course_run_id = 'f4800000-0000-0000-0000-000000000002'
    where course_run_id = 'f4800000-0000-0000-0000-000000000001'$$,
  'å flytte til et annet kurs går fint');
select lives_ok($$
  update public.enrollments set status = 'completed'
  where course_run_id = 'f4800000-0000-0000-0000-000000000002';
  update public.enrollments set status = 'active'
  where course_run_id = 'f4800000-0000-0000-0000-000000000003'$$,
  'når det første er fullført, kan det neste begynne');

select * from finish();
rollback;
