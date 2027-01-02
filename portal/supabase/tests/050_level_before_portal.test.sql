begin;

select plan(4);

insert into public.profiles (id, display_name, normalized_email)
values ('f5000000-0000-0000-0000-0000000000a1', 'Ola Testesen',
  'ola.fortid@nivaa.invalid');

select lives_ok(
  $$update public.profiles set level_before_portal = 2
    where id = 'f5000000-0000-0000-0000-0000000000a1'$$,
  'Trener 2 før portalen kan registreres');
select throws_ok(
  $$update public.profiles set level_before_portal = 3
    where id = 'f5000000-0000-0000-0000-0000000000a1'$$,
  '23514', null, 'bare Trener 1 og 2 kan registreres');
select ok(
  not has_column_privilege(
    'authenticated', 'public.profiles', 'level_before_portal', 'update'),
  'en innlogget bruker kan ikke sette det selv');
select ok(
  not has_column_privilege(
    'anon', 'public.profiles', 'level_before_portal', 'select'),
  'en utlogget kan ikke lese det');

select * from finish();
rollback;
