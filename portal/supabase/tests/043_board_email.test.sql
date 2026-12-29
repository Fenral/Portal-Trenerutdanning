begin;

select plan(6);

delete from public.outbox_events;
create temp table board as
select 'b1030000-0000-0000-0000-000000000001'::uuid as course_run_id,
  (select count(*)::integer from public.enrollments
   where course_run_id = 'b1030000-0000-0000-0000-000000000001'
     and status = 'active') as participants;
grant select on board to authenticated;

set local role authenticated;
select set_config('request.jwt.claims',
  '{"sub":"d0000000-0000-0000-0000-000000000004","role":"authenticated"}', true);
select lives_ok(
  $$insert into public.course_announcements
      (id, course_run_id, author_profile_id, author_name, title, contact_info)
    select '58430000-0000-0000-0000-000000000001', course_run_id,
      private.current_profile_id(), 'Trenerutdanningen', 'Husk regntøy',
      'Kari Lærer, 900 00 000'
    from board$$,
  'the course lead posts with contact info'
);
reset role;

select is(
  (select count(*)::integer from public.outbox_events
   where payload ->> 'template' = 'announcement'),
  (select participants from board),
  'every active participant gets one e-mail'
);
select ok(
  not exists (select 1 from public.outbox_events
    where payload::text like '%regntøy%' or payload::text like '%900 00%'),
  'the queue holds a pointer, not the text'
);

update public.course_announcements set title = 'Husk regntøy og paraply'
where id = '58430000-0000-0000-0000-000000000001';
select is(
  (select count(*)::integer from public.outbox_events
   where payload ->> 'template' = 'announcement'),
  (select participants from board),
  'an edit does not send the e-mail again'
);

insert into public.course_announcements
  (course_run_id, author_profile_id, author_name, title)
select course_run_id, 'c0000000-0000-0000-0000-000000000001',
  'Trenerutdanningen', 'Uten kontaktinfo'
from board;
select is(
  (select count(*)::integer from public.outbox_events
   where payload ->> 'template' = 'announcement'),
  (select participants from board),
  'a post without contact info sends nothing'
);
select throws_ok(
  $$insert into public.course_announcements
      (course_run_id, author_profile_id, author_name, title, contact_info)
    select course_run_id, 'c0000000-0000-0000-0000-000000000001',
      'Trenerutdanningen', 'Tom kontakt', '   '
    from board$$,
  '23514', null, 'blank contact info is refused'
);

select * from finish();
rollback;
