-- Ett kurs om gangen på Trener 1, 2 og 3 (Sivert 02.01.2027). Etterutdanning
-- ved siden av kommer senere og får egne maler, så regelen gjelder bare de
-- tre kodene. Et kurs som er over, stopper ikke det neste. Rader som finnes
-- fra før, røres ikke.
create function private.enforce_one_active_course()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  today date := (now() at time zone 'Europe/Oslo')::date;
begin
  -- En markør etter flytting kan aldri bli aktiv; det stopper en egen regel.
  if new.status <> 'active' or new.moved_to_course_run_id is not null then
    return new;
  end if;
  if tg_op = 'UPDATE'
    and old.status = 'active'
    and old.course_run_id = new.course_run_id then
    return new;
  end if;

  if not exists (
    select 1
    from public.course_runs as run
    join public.course_templates as template on template.id = run.template_id
    where run.id = new.course_run_id
      and run.ends_on >= today
      and template.code in ('T1', 'T2', 'T3')
  ) then
    return new;
  end if;

  -- To samtidige påmeldinger av samme person skal ikke begge slippe gjennom.
  perform 1 from public.profiles
  where id = new.profile_id for no key update;

  if exists (
    select 1
    from public.enrollments as other
    join public.course_runs as run on run.id = other.course_run_id
    join public.course_templates as template on template.id = run.template_id
    where other.profile_id = new.profile_id
      and other.id <> new.id
      and other.course_run_id <> new.course_run_id
      and other.status = 'active'
      and run.ends_on >= today
      and template.code in ('T1', 'T2', 'T3')
  ) then
    raise exception using
      errcode = '22023', message = 'ENROLLMENT_ALREADY_ACTIVE';
  end if;

  return new;
end;
$$;

revoke all on function private.enforce_one_active_course()
  from public, anon, authenticated;

create trigger enrollments_one_active_course
before insert or update of status, course_run_id on public.enrollments
for each row execute function private.enforce_one_active_course();
