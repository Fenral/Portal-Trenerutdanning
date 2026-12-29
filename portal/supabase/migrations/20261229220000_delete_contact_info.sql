-- Arkivet (Sivert 29.12.2026): hvem som har fullført hva, blir stående, med
-- e-post og telefon. Ber noen om sletting, fjernes kontaktinfoen, mens navn,
-- klubb, kurs og diplom består. Full anonymisering finnes fra før
-- (anonymize_person) og krever to administratorer.
create function public.delete_contact_info(target_profile_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor uuid := private.current_profile_id();
  chain uuid[];
  accounts uuid[];
  emails text[];
begin
  if actor is null or not private.is_administrator() then
    raise exception using errcode = '42501', message = 'CONTACT_DELETE_FORBIDDEN';
  end if;

  perform 1 from public.profiles
  where id = delete_contact_info.target_profile_id
  for update;
  if not found then
    raise exception using errcode = '22023', message = 'CONTACT_PROFILE_NOT_FOUND';
  end if;

  -- Personen selv og kontoer som er slått sammen inn i hen.
  with recursive merge_chain as (
    select delete_contact_info.target_profile_id as profile_id
    union
    select merge_row.source_profile_id
    from public.person_merges as merge_row
    join merge_chain on merge_chain.profile_id = merge_row.target_profile_id
    where merge_row.reversed_at is null
  )
  select array_agg(profile_id) into chain from merge_chain;

  -- E-posten er innloggingen: den som har en rolle eller er på et kurs som
  -- ikke er ferdig, må beholde den.
  if exists (
    select 1 from public.role_assignments
    where profile_id = any(chain) and revoked_at is null
      and role <> 'student'
  ) then
    raise exception using errcode = '22023', message = 'CONTACT_HAS_ROLE';
  end if;
  if exists (
    select 1
    from public.enrollments as enrollment
    join public.course_runs as run on run.id = enrollment.course_run_id
    where enrollment.profile_id = any(chain)
      and enrollment.status <> 'withdrawn'
      and run.ends_on >= current_date
  ) then
    raise exception using errcode = '22023', message = 'CONTACT_COURSE_NOT_ENDED';
  end if;

  select coalesce(array_agg(candidate.email), '{}'::text[]) into emails
  from (
    select normalized_email as email
    from public.profiles where id = any(chain)
    union
    select source_snapshot ->> 'normalized_email'
    from public.person_merges where source_profile_id = any(chain)
  ) as candidate
  where candidate.email is not null;

  select coalesce(array_agg(user_id), '{}'::uuid[]) into accounts
  from public.user_accounts where profile_id = any(chain);

  update public.user_accounts
  set is_active = false,
    normalized_email = 'anonymisert-' || user_id::text || '@anonymisert.invalid'
  where user_id = any(accounts);

  update auth.users
  set email = 'anonymisert-' || id::text || '@anonymisert.invalid',
    raw_user_meta_data = '{}'::jsonb,
    phone = null
  where id = any(accounts);

  update auth.identities
  set identity_data = jsonb_build_object(
    'sub', user_id::text,
    'email', 'anonymisert-' || user_id::text || '@anonymisert.invalid'
  )
  where user_id = any(accounts);

  update public.invitations
  set normalized_email = 'anonymisert-' || id::text || '@anonymisert.invalid'
  where claimed_by = any(chain) or normalized_email = any(emails);

  update public.person_merges
  set source_snapshot = source_snapshot || jsonb_build_object(
    'normalized_email',
      'anonymisert-' || (source_snapshot ->> 'id') || '@anonymisert.invalid',
    'phone', null
  )
  where source_profile_id = any(chain);

  delete from public.practice_attestors
  where enrollment_id in (
    select id from public.enrollments where profile_id = any(chain)
  );

  -- Triggerne på adressen fjerner mentor, klubbkontakt og kjønn.
  update public.profiles
  set normalized_email = 'anonymisert-' || id::text || '@anonymisert.invalid',
    phone = null,
    updated_at = now()
  where id = any(chain);

  insert into public.audit_events (
    actor_profile_id, action, entity_type, entity_id
  )
  values (
    actor, 'person.contact_info_deleted', 'profile',
    delete_contact_info.target_profile_id::text
  );
end;
$$;

revoke all on function public.delete_contact_info(uuid)
  from public, anon, authenticated;
grant execute on function public.delete_contact_info(uuid) to authenticated;
