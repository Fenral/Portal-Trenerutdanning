-- ADM-01: administrator kan tildele og fjerne kursroller i portalen.
--
-- Fram til nå var /admin/access skrivebeskyttet, og den viktigste
-- administratorhandlingen — å gi en kurslærer tilgang til kullet sitt — måtte
-- gjøres av en systemadministrator utenfor portalen. role_assignments har
-- ingen INSERT/UPDATE-policy, så skrivingen går gjennom security definer-
-- funksjoner som selv håndhever hvem som får gjøre hva, og som alltid
-- etterlater et audit-spor.

create or replace function public.grant_course_role(
  target_profile_id uuid,
  target_course_run_id uuid,
  target_role public.portal_role
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor_profile_id uuid;
  existing_id uuid;
  new_id uuid;
begin
  actor_profile_id := private.current_profile_id();

  if actor_profile_id is null or not private.is_administrator() then
    raise exception using errcode = '42501', message = 'ROLE_GRANT_FORBIDDEN';
  end if;

  -- Kun kursroller. Administrator og redaktør er systemroller og skal ikke
  -- kunne deles ut fra kursflaten.
  if target_role not in ('course_teacher', 'course_lead') then
    raise exception using
      errcode = '22023', message = 'ROLE_GRANT_UNSUPPORTED_ROLE';
  end if;

  if not exists (
    select 1 from public.course_runs where id = target_course_run_id
  ) then
    raise exception using
      errcode = '22023', message = 'ROLE_GRANT_COURSE_NOT_FOUND';
  end if;

  if not exists (
    select 1 from public.profiles
    where id = target_profile_id
      and normalized_email not like '%@anonymisert.invalid'
  ) then
    raise exception using
      errcode = '22023', message = 'ROLE_GRANT_PROFILE_INVALID';
  end if;

  -- Allerede aktiv? Da er handlingen et no-op, ikke en ny rad.
  select id into existing_id
  from public.role_assignments
  where profile_id = target_profile_id
    and course_run_id = target_course_run_id
    and role = target_role
    and revoked_at is null
  limit 1;

  if existing_id is not null then
    return existing_id;
  end if;

  insert into public.role_assignments
    (profile_id, role, course_run_id, granted_by)
  values
    (target_profile_id, target_role, target_course_run_id, actor_profile_id)
  returning id into new_id;

  insert into public.audit_events (
    actor_profile_id, action, entity_type, entity_id, after_data
  )
  values (
    actor_profile_id,
    'role.granted',
    'role_assignment',
    new_id::text,
    jsonb_build_object(
      'profileId', target_profile_id,
      'role', target_role,
      'courseRunId', target_course_run_id
    )
  );

  return new_id;
end;
$$;

create or replace function public.revoke_course_role(assignment_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor_profile_id uuid;
  assignment_row public.role_assignments%rowtype;
begin
  actor_profile_id := private.current_profile_id();

  if actor_profile_id is null or not private.is_administrator() then
    raise exception using errcode = '42501', message = 'ROLE_REVOKE_FORBIDDEN';
  end if;

  select * into assignment_row
  from public.role_assignments
  where id = assignment_id
  for update;

  if not found or assignment_row.revoked_at is not null then
    raise exception using
      errcode = '22023', message = 'ROLE_REVOKE_NOT_FOUND';
  end if;

  if assignment_row.role not in ('course_teacher', 'course_lead') then
    raise exception using
      errcode = '22023', message = 'ROLE_REVOKE_UNSUPPORTED_ROLE';
  end if;

  update public.role_assignments
  set revoked_at = now()
  where id = assignment_id;

  insert into public.audit_events (
    actor_profile_id, action, entity_type, entity_id, after_data
  )
  values (
    actor_profile_id,
    'role.revoked',
    'role_assignment',
    assignment_id::text,
    jsonb_build_object(
      'profileId', assignment_row.profile_id,
      'role', assignment_row.role,
      'courseRunId', assignment_row.course_run_id
    )
  );
end;
$$;

revoke all on function
  public.grant_course_role(uuid, uuid, public.portal_role)
  from public, anon, authenticated;
grant execute on function
  public.grant_course_role(uuid, uuid, public.portal_role)
  to authenticated;

revoke all on function public.revoke_course_role(uuid)
  from public, anon, authenticated;
grant execute on function public.revoke_course_role(uuid) to authenticated;
