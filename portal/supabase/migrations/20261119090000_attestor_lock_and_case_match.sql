-- To funn fra review av 232a02b.
--
-- 1) Vurderingsgrunnlaget kunne endres etter innsending. Praksisøkter og
--    innsendingssnapshot er allerede immutable, men attestantene omgikk det:
--    studenten kunne bytte hvem som bekreftet økta etter at læreren hadde
--    godkjent den, uten spor. Anonymisering må fortsatt kunne slette.
-- 2) Godkjenningens saksreferanse var ubegrenset fritekst og ble aldri
--    sammenlignet ved bruk, så en godkjenning for sak A kunne forbrukes i
--    sak B — og fritekst med navn kunne bli stående i tabellen.

-- --------------------------------------------------------------------------
-- 1) Lås attestantgrunnlaget når økta inngår i en innsending til vurdering
-- --------------------------------------------------------------------------

create or replace function private.practice_entry_is_locked(entry_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.practice_submissions as submission
    where submission.status in
        ('submitted', 'approved_manual', 'approved_auto')
      and entry_id = any(submission.included_entry_ids)
  );
$$;

revoke all on function private.practice_entry_is_locked(uuid)
  from public, anon, authenticated;
grant execute on function private.practice_entry_is_locked(uuid)
  to authenticated;

drop policy practice_attestors_self_insert on public.practice_attestors;

create policy practice_attestors_self_insert
on public.practice_attestors
for insert
to authenticated
with check (
  created_by = (select private.current_profile_id())
  and not private.practice_entry_is_locked(practice_entry_id)
  and exists (
    select 1
    from public.practice_entries as entry
    join public.enrollments as enrollment
      on enrollment.id = entry.enrollment_id
    where entry.id = practice_attestors.practice_entry_id
      and entry.enrollment_id = practice_attestors.enrollment_id
      and entry.course_run_id = practice_attestors.course_run_id
      and enrollment.profile_id = (select private.current_profile_id())
  )
);

drop policy practice_attestors_self_delete on public.practice_attestors;

-- Anonymisering går som security definer og er ikke bundet av denne policyen.
create policy practice_attestors_self_delete
on public.practice_attestors
for delete
to authenticated
using (
  created_by = (select private.current_profile_id())
  and not private.practice_entry_is_locked(practice_entry_id)
);

-- --------------------------------------------------------------------------
-- 2) Samme saksnummerformat på godkjenningen, og samme sak ved bruk
-- --------------------------------------------------------------------------

-- Rydd bort eventuelle gamle rader som ikke holder formatet før constrainten.
delete from public.person_anonymization_approvals
where case_reference !~ '^[A-ZÆØÅ]{2,10}-[0-9]{4}-[0-9]{1,6}$';

alter table public.person_anonymization_approvals
  alter column case_reference type public.case_reference;
