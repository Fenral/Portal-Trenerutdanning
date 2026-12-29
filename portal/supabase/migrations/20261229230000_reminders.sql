-- Påminnelser (Sivert 29.12.2026): den som ikke har logget inn sju dager etter
-- velkomst-e-posten, får en automatisk påminnelse med ny lenke. Administrator
-- kan i tillegg sende påminnelser selv, til én eller til alle som mangler noe.

create function private.has_signed_in(target_profile_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.user_accounts as account
    join auth.users as login on login.id = account.user_id
    where account.profile_id = target_profile_id
      and login.last_sign_in_at is not null
  );
$$;
revoke all on function private.has_signed_in(uuid)
  from public, anon, authenticated;

-- Kjøres av e-postjobben. Nøkkelen gjør at den går én gang per deltaker.
create function public.enqueue_login_reminders(
  reminder_now timestamptz default now()
)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  queued integer;
begin
  if extract(hour from reminder_now at time zone 'Europe/Oslo')
    not between 8 and 19
  then
    return 0;
  end if;

  insert into public.outbox_events (event_type, idempotency_key, payload)
  select 'notification.email', 'login_reminder:' || enrollment.id::text,
    jsonb_build_object(
      'template', 'login_reminder',
      'enrollmentId', enrollment.id,
      'requestedBy', welcome.payload ->> 'requestedBy'
    )
  from public.outbox_events as welcome
  join public.notification_deliveries as delivery
    on delivery.outbox_event_id = welcome.id
    and delivery.provider_message_id not like 'not-sent:%'
  join public.enrollments as enrollment
    on enrollment.id::text = welcome.payload ->> 'enrollmentId'
    and enrollment.status = 'active'
  join public.course_runs as run
    on run.id = enrollment.course_run_id
    and run.ends_on >= (reminder_now at time zone 'Europe/Oslo')::date
  where welcome.event_type = 'notification.email'
    and welcome.payload ->> 'template' = 'welcome'
    and welcome.status = 'delivered'
    and welcome.delivered_at <= reminder_now - interval '7 days'
    and not private.has_signed_in(enrollment.profile_id)
  on conflict (idempotency_key) do nothing;
  get diagnostics queued = row_count;
  return queued;
end;
$$;
revoke all on function public.enqueue_login_reminders(timestamptz)
  from public, anon, authenticated;
grant execute on function public.enqueue_login_reminders(timestamptz)
  to service_role;

-- target_items: [{"enrollmentId": …, "missing": "Oppmøte, Ernæring"}].
-- Den som aldri har logget inn, får lenken til innlogging i stedet. Høyst én
-- om dagen per deltaker, så et dobbelttrykk ikke blir to e-poster.
create function public.send_reminders(target_items jsonb)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor_profile_id uuid := private.require_email_administrator();
  today date := (now() at time zone 'Europe/Oslo')::date;
  queued integer;
begin
  insert into public.outbox_events (event_type, idempotency_key, payload)
  select distinct on (enrollment.id) 'notification.email',
    'manual_reminder:' || enrollment.id::text || ':' || today,
    case when private.has_signed_in(enrollment.profile_id)
      then jsonb_build_object(
        'template', 'missing_reminder',
        'enrollmentId', enrollment.id,
        'detail', left(item ->> 'missing', 1000),
        'path', '/student/studieplan?kurs=' || enrollment.course_run_id
      )
      else jsonb_build_object(
        'template', 'login_reminder',
        'enrollmentId', enrollment.id,
        'requestedBy', actor_profile_id
      )
    end
  from jsonb_array_elements(coalesce(target_items, '[]'::jsonb)) as item
  join public.enrollments as enrollment
    on enrollment.id::text = item ->> 'enrollmentId'
    and enrollment.status = 'active'
  where nullif(btrim(item ->> 'missing'), '') is not null
  on conflict (idempotency_key) do nothing;
  get diagnostics queued = row_count;

  insert into public.audit_events (
    actor_profile_id, action, entity_type, entity_id, after_data
  )
  values (
    actor_profile_id, 'email.reminders_sent', 'notification', 'manual_reminder',
    jsonb_build_object('count', queued)
  );
  return queued;
end;
$$;
revoke all on function public.send_reminders(jsonb) from public, anon;
grant execute on function public.send_reminders(jsonb) to authenticated;
