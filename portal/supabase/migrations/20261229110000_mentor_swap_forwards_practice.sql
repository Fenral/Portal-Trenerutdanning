-- Bytter administrator eller kurslærer mentor mens praksisen venter på svar,
-- sperres den gamle lenken og den nye mentoren får praksisen (29.12.2026).

drop function public.set_practice_supervisor(uuid, uuid, text, text, text);

create function public.set_practice_supervisor(target_enrollment_id uuid, target_activity_id uuid, target_full_name text, target_email text, target_club_name text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  actor_profile_id uuid;
  is_owner boolean;
  existing public.practice_supervisors%rowtype;
  open_link public.practice_supervisor_links%rowtype;
  new_link public.practice_supervisor_links%rowtype;
begin
  actor_profile_id := private.require_practice_owner_or_staff(
    target_enrollment_id, target_activity_id);
  select enrollment.profile_id = actor_profile_id into is_owner
  from public.enrollments as enrollment
  where enrollment.id = target_enrollment_id;
  select supervisor.* into existing
  from public.practice_supervisors as supervisor
  where supervisor.enrollment_id = target_enrollment_id;

  -- Deltakeren fyller inn det som mangler, men bytter ikke ut den som skal
  -- godkjenne.
  if is_owner and (
    existing.email is not null
    or (existing.full_name is not null and existing.full_name <>
      regexp_replace(btrim(coalesce(target_full_name, '')), '\s+', ' ', 'g'))
  ) then
    raise exception using errcode = '42501', message = 'PRACTICE_SUPERVISOR_LOCKED';
  end if;

  if nullif(btrim(coalesce(target_email, '')), '') is null then
    raise exception using errcode = '22023', message = 'PRACTICE_SUPERVISOR_EMAIL_INVALID';
  end if;
  -- Praksisen kan ligge hos mentoren som byttes ut.
  if private.practice_signoff_pending(target_enrollment_id, target_activity_id) then
    select link.* into open_link
    from public.practice_supervisor_links as link
    where link.enrollment_id = target_enrollment_id
      and link.activity_id = target_activity_id
      and link.submits_practice
      and link.revoked_at is null
    order by link.created_at desc
    limit 1;
  end if;

  perform private.store_practice_mentor(
    target_enrollment_id, target_full_name, target_email, target_club_name, is_owner);

  -- Ingen navn eller e-post i revisjonssporet: det er tredjeparts-PII.
  insert into public.audit_events (actor_profile_id, action, entity_type, entity_id)
  values (actor_profile_id, 'practice.supervisor_set', 'enrollment', target_enrollment_id::text);

  -- Den gamle lenken er sperret nå. Den nye mentoren får samme innsending:
  -- tidspunktet står, så deltakeren taper ikke fristen på byttet. Koden er
  -- ukjent til set_practice_link_token setter den ekte.
  if open_link.id is null or exists (
    select 1 from public.practice_supervisor_links as link
    where link.id = open_link.id and link.revoked_at is null
  ) then
    return null;
  end if;
  insert into public.practice_supervisor_links (
    enrollment_id, activity_id, token_hash, supervisor_name, supervisor_email,
    created_by, created_at, expires_at, submits_practice
  )
  select target_enrollment_id, target_activity_id,
    encode(extensions.gen_random_bytes(32), 'hex'), supervisor.full_name,
    supervisor.email, actor_profile_id, open_link.created_at,
    open_link.created_at + interval '60 days', true
  from public.practice_supervisors as supervisor
  where supervisor.enrollment_id = target_enrollment_id
    and open_link.created_at + interval '60 days' > now()
  returning * into new_link;
  if new_link.id is null then return null; end if;
  return jsonb_build_object(
    'linkId', new_link.id,
    'supervisorName', new_link.supervisor_name,
    'supervisorEmail', new_link.supervisor_email,
    'studentName', (
      select profile.display_name
      from public.enrollments as enrollment
      join public.profiles as profile on profile.id = enrollment.profile_id
      where enrollment.id = target_enrollment_id
    ),
    'expiresAt', new_link.expires_at,
    'resent', false
  );
end;
$function$;

revoke all on function public.set_practice_supervisor(uuid, uuid, text, text, text)
  from public, anon;
grant execute on function public.set_practice_supervisor(uuid, uuid, text, text, text)
  to authenticated;
