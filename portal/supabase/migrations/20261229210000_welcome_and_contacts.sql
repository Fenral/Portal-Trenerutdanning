-- Velkomst-e-post, e-post som ikke kom fram, og kontaktinfo (Sivert
-- 29.12.2026).
--
-- 1. Hver samling har kontaktinfo til klubben den holdes i. Bare kurslæreren
--    på kurset og administrator ser den, derfor en egen tabell: deltakerne
--    leser course_sessions.
-- 2. Klubbkontakten som meldte på deltakeren, lagres med påmeldingen.
-- 3. Nye deltakere får velkomst-e-post, og klubbkontakten får beskjed.
-- 4. Administrator ser e-post som ikke kom fram og hvem som har logget inn, og
--    kan sende på nytt.

create table public.course_session_contacts (
  session_id uuid primary key
    references public.course_sessions(id) on delete cascade,
  contact text not null
    constraint course_session_contacts_length
    check (char_length(btrim(contact)) between 2 and 200),
  updated_at timestamptz not null default now()
);

alter table public.course_session_contacts enable row level security;
revoke all on table public.course_session_contacts from anon, authenticated;
grant select on table public.course_session_contacts to authenticated;
grant select on table public.course_session_contacts to service_role;

create policy course_session_contacts_staff_select
on public.course_session_contacts
for select
to authenticated
using (
  (select private.is_administrator())
  or exists (
    select 1 from public.course_sessions as session
    where session.id = course_session_contacts.session_id
      and private.has_course_role(
        session.course_run_id,
        array['course_teacher', 'course_lead']::public.portal_role[]
      )
  )
);

-- Tom tekst fjerner kontakten.
create function public.set_session_contact(
  target_session_id uuid,
  target_contact text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor_profile_id uuid := private.require_session_administrator();
  clean text := nullif(btrim(coalesce(target_contact, '')), '');
begin
  if not exists (
    select 1 from public.course_sessions where id = target_session_id
  ) then
    raise exception using
      errcode = '22023', message = 'COURSE_SESSION_NOT_FOUND';
  end if;
  if char_length(clean) not between 2 and 200 then
    raise exception using
      errcode = '22023', message = 'COURSE_SESSION_CONTACT_INVALID';
  end if;

  if clean is null then
    delete from public.course_session_contacts
    where session_id = target_session_id;
    if not found then return; end if;
  else
    insert into public.course_session_contacts as existing (session_id, contact)
    values (target_session_id, clean)
    on conflict (session_id) do update
    set contact = excluded.contact, updated_at = now()
    where existing.contact is distinct from excluded.contact;
    if not found then return; end if;
  end if;

  -- Revisjonssporet kan ikke slettes, så kontaktinfoen står ikke der.
  insert into public.audit_events (
    actor_profile_id, action, entity_type, entity_id, after_data
  )
  values (
    actor_profile_id, 'course_session.contact_set', 'course_session',
    target_session_id::text, jsonb_build_object('hasContact', clean is not null)
  );
end;
$$;

revoke all on function public.set_session_contact(uuid, text) from public, anon;
grant execute on function public.set_session_contact(uuid, text) to authenticated;

create table public.enrollment_contacts (
  enrollment_id uuid primary key
    references public.enrollments(id) on delete cascade,
  contact_name text
    constraint enrollment_contacts_name_length
    check (char_length(contact_name) between 1 and 120),
  contact_email text not null
    constraint enrollment_contacts_email_format
    check (
      contact_email = lower(btrim(contact_email))
      and char_length(contact_email) between 3 and 254
      and contact_email ~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]{2,}$'
    ),
  updated_at timestamptz not null default now()
);

create table public.email_bounces (
  provider_event_id text primary key,
  normalized_email text not null,
  reason text,
  occurred_at timestamptz not null
);
create index email_bounces_email_idx
  on public.email_bounces (normalized_email, occurred_at);

-- Bare serveren og funksjonene under leser disse.
alter table public.enrollment_contacts enable row level security;
alter table public.email_bounces enable row level security;
revoke all on table public.enrollment_contacts from anon, authenticated;
revoke all on table public.email_bounces from anon, authenticated;
grant select on table public.enrollment_contacts to service_role;
grant select, insert on table public.email_bounces to service_role;

create function private.scrub_contacts_on_anonymize()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.enrollment_contacts
  where enrollment_id in (
    select id from public.enrollments where profile_id = new.id
  );
  delete from public.email_bounces
  where normalized_email = old.normalized_email;
  return new;
end;
$$;
revoke all on function private.scrub_contacts_on_anonymize()
  from public, anon, authenticated;

create trigger profiles_scrub_contacts
after update of normalized_email on public.profiles
for each row when (
  new.normalized_email like '%@anonymisert.invalid'
  and old.normalized_email is distinct from new.normalized_email
)
execute function private.scrub_contacts_on_anonymize();

create function private.require_email_administrator()
returns uuid
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  actor_profile_id uuid := private.current_profile_id();
begin
  if actor_profile_id is null or not private.is_administrator() then
    raise exception using errcode = '42501', message = 'EMAIL_ADMIN_ONLY';
  end if;
  return actor_profile_id;
end;
$$;
revoke all on function private.require_email_administrator()
  from public, anon, authenticated;

-- Etter importen: lagrer klubbkontaktene og køer velkomst-e-post til de nye.
-- Klubbkontakten får én e-post for alle de nye hen har meldt på.
create function public.register_signups(
  target_course_run_id uuid,
  target_contacts jsonb,
  new_enrollment_ids uuid[],
  send_welcome boolean
)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor_profile_id uuid := private.require_email_administrator();
  queued integer := 0;
begin
  insert into public.enrollment_contacts (
    enrollment_id, contact_name, contact_email
  )
  select distinct on (enrollment.id)
    enrollment.id,
    nullif(left(btrim(coalesce(item ->> 'contactName', '')), 120), ''),
    lower(btrim(item ->> 'contactEmail'))
  from jsonb_array_elements(coalesce(target_contacts, '[]'::jsonb)) as item
  join public.profiles as profile
    on profile.normalized_email = lower(btrim(item ->> 'email'))
  join public.enrollments as enrollment
    on enrollment.profile_id = profile.id
    and enrollment.course_run_id = target_course_run_id
  where nullif(btrim(item ->> 'contactEmail'), '') is not null
  on conflict (enrollment_id) do update
  set contact_name = excluded.contact_name,
      contact_email = excluded.contact_email,
      updated_at = now();

  if not send_welcome then return 0; end if;

  insert into public.outbox_events (event_type, idempotency_key, payload)
  select 'notification.email', 'welcome:' || enrollment.id::text,
    jsonb_build_object(
      'template', 'welcome',
      'enrollmentId', enrollment.id,
      'requestedBy', actor_profile_id
    )
  from public.enrollments as enrollment
  where enrollment.id = any (new_enrollment_ids)
    and enrollment.course_run_id = target_course_run_id
    and enrollment.status = 'active'
  on conflict (idempotency_key) do nothing;
  get diagnostics queued = row_count;

  insert into public.outbox_events (event_type, idempotency_key, payload)
  select 'notification.email', 'welcome_contact:' || min(enrollment.id::text),
    jsonb_build_object(
      'template', 'welcome_contact',
      'enrollmentId', min(enrollment.id::text),
      'enrollmentIds', jsonb_agg(enrollment.id)
    )
  from public.enrollments as enrollment
  join public.profiles as profile on profile.id = enrollment.profile_id
  join public.enrollment_contacts as contact
    on contact.enrollment_id = enrollment.id
    -- Har klubben oppgitt sin egen adresse to ganger, holder én e-post.
    and contact.contact_email <> profile.normalized_email
  where enrollment.id = any (new_enrollment_ids)
    and enrollment.course_run_id = target_course_run_id
    and enrollment.status = 'active'
  group by contact.contact_email
  on conflict (idempotency_key) do nothing;

  return queued;
end;
$$;

revoke all on function public.register_signups(uuid, jsonb, uuid[], boolean)
  from public, anon;
grant execute on function public.register_signups(uuid, jsonb, uuid[], boolean)
  to authenticated;

-- Velkomst-e-posten til én deltaker, første gang eller på nytt.
create function public.send_welcome_email(target_enrollment_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor_profile_id uuid := private.require_email_administrator();
begin
  if not exists (
    select 1 from public.enrollments
    where id = target_enrollment_id and status = 'active'
  ) then
    raise exception using errcode = '22023', message = 'WELCOME_NOT_ENROLLED';
  end if;
  -- To trykk etter hverandre er én e-post.
  if exists (
    select 1 from public.outbox_events
    where event_type = 'notification.email'
      and payload ->> 'template' = 'welcome'
      and payload ->> 'enrollmentId' = target_enrollment_id::text
      and status in ('pending', 'processing')
  ) then return; end if;

  -- De gamle forsøkene er avløst og skal ikke stå som feil.
  delete from public.outbox_events
  where event_type = 'notification.email'
    and payload ->> 'template' = 'welcome'
    and payload ->> 'enrollmentId' = target_enrollment_id::text;
  insert into public.outbox_events (event_type, idempotency_key, payload)
  values (
    'notification.email', 'welcome:' || target_enrollment_id::text,
    jsonb_build_object(
      'template', 'welcome',
      'enrollmentId', target_enrollment_id,
      'requestedBy', actor_profile_id
    )
  );
  insert into public.audit_events (
    actor_profile_id, action, entity_type, entity_id
  )
  values (
    actor_profile_id, 'email.welcome_requested', 'enrollment',
    target_enrollment_id::text
  );
end;
$$;

revoke all on function public.send_welcome_email(uuid) from public, anon;
grant execute on function public.send_welcome_email(uuid) to authenticated;

-- Hver e-post i køen med mottaker og hvordan det gikk:
-- queued, sent, failed (serveren ga opp), expired (for gammel da utsendingen
-- virket), bounced (avvist av mottakerens e-postserver) eller cancelled.
create function private.email_log(since timestamptz)
returns table (
  event_id uuid,
  template text,
  enrollment_id uuid,
  recipient_name text,
  recipient_email text,
  outcome text,
  occurred_at timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
  with mail as (
    select event.id, event.status, event.created_at, event.delivered_at,
      delivery.provider_message_id,
      case when event.event_type = 'invitation.email' then 'invitation'
        else event.payload ->> 'template' end as template,
      enrollment.id as enrollment_id,
      case
        when event.event_type = 'invitation.email' then invitation.normalized_email
        when event.payload ->> 'template' = 'welcome_contact'
          then coalesce(contact.contact_name, contact.contact_email)
        else profile.display_name
      end as recipient_name,
      case
        when event.event_type = 'invitation.email' then invitation.normalized_email
        when event.payload ->> 'template' = 'welcome_contact'
          then contact.contact_email
        else profile.normalized_email
      end as recipient_email
    from public.outbox_events as event
    left join public.notification_deliveries as delivery
      on delivery.outbox_event_id = event.id
    left join public.enrollments as enrollment
      on enrollment.id::text = event.payload ->> 'enrollmentId'
    left join public.enrollment_contacts as contact
      on contact.enrollment_id = enrollment.id
    left join public.profiles as profile
      on profile.id::text = coalesce(
        nullif(event.payload ->> 'recipientProfileId', ''),
        enrollment.profile_id::text)
    left join public.invitations as invitation
      on event.event_type = 'invitation.email'
      and invitation.id::text = event.payload ->> 'invitationId'
    where event.event_type in ('notification.email', 'invitation.email')
      and event.created_at >= since
  ),
  attributed as (
    select mail.*, bounce.occurred_at as bounced_at
    from mail
    -- Meldingen oppgir bare adressen, så den gjelder siste e-post dit.
    left join lateral (
      select item.occurred_at
      from public.email_bounces as item
      where item.normalized_email = mail.recipient_email
        and mail.status = 'delivered'
        and mail.provider_message_id not like 'not-sent:%'
        and item.occurred_at >= mail.delivered_at
        and not exists (
          select 1 from mail as later
          where later.recipient_email = mail.recipient_email
            and later.status = 'delivered'
            and later.delivered_at > mail.delivered_at
            and later.delivered_at <= item.occurred_at
        )
      order by item.occurred_at desc
      limit 1
    ) as bounce on true
  )
  select id, template, enrollment_id, recipient_name, recipient_email,
    case
      when status in ('pending', 'processing') then 'queued'
      when status = 'failed' then 'failed'
      when bounced_at is not null then 'bounced'
      when provider_message_id = 'not-sent:expired' then 'expired'
      when provider_message_id like 'not-sent:%' then 'cancelled'
      else 'sent'
    end,
    coalesce(bounced_at, delivered_at, created_at)
  from attributed;
$$;
revoke all on function private.email_log(timestamptz)
  from public, anon, authenticated;

create function public.list_undelivered_emails()
returns table (
  event_id uuid,
  template text,
  course_run_id uuid,
  course_title text,
  enrollment_id uuid,
  recipient_name text,
  recipient_email text,
  outcome text,
  occurred_at timestamptz
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform private.require_email_administrator();
  return query
  select mail.event_id, mail.template, run.id, run.title, mail.enrollment_id,
    mail.recipient_name, mail.recipient_email, mail.outcome, mail.occurred_at
  from private.email_log(now() - interval '60 days') as mail
  left join public.enrollments as enrollment on enrollment.id = mail.enrollment_id
  left join public.course_runs as run on run.id = enrollment.course_run_id
  where mail.outcome in ('failed', 'bounced', 'expired')
  order by mail.occurred_at desc
  limit 500;
end;
$$;

revoke all on function public.list_undelivered_emails() from public, anon;
grant execute on function public.list_undelivered_emails() to authenticated;

create function public.resend_emails(target_event_ids uuid[])
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor_profile_id uuid := private.require_email_administrator();
  wanted uuid[];
begin
  select array_agg(mail.event_id) into wanted
  from private.email_log(now() - interval '60 days') as mail
  where mail.event_id = any (target_event_ids)
    and mail.outcome in ('failed', 'bounced', 'expired');
  if wanted is null then return 0; end if;

  delete from public.notification_incidents
  where outbox_event_id = any (wanted);
  delete from public.notification_deliveries
  where outbox_event_id = any (wanted);
  -- created_at settes på nytt: e-post eldre enn tre dager sendes ikke.
  update public.outbox_events
  set status = 'pending', attempts = 0, available_at = now(),
      created_at = now(), delivered_at = null, last_error_code = null
  where id = any (wanted);

  insert into public.audit_events (
    actor_profile_id, action, entity_type, entity_id
  )
  select actor_profile_id, 'email.resent', 'outbox_event', item.id::text
  from unnest(wanted) as item(id);
  return cardinality(wanted);
end;
$$;

revoke all on function public.resend_emails(uuid[]) from public, anon;
grant execute on function public.resend_emails(uuid[]) to authenticated;

-- Innlogging, velkomst-e-post og klubbkontakt for deltakerne på et kurs.
create function public.get_course_onboarding(target_course_run_id uuid)
returns table (
  enrollment_id uuid,
  last_sign_in_at timestamptz,
  contact_name text,
  contact_email text,
  welcome_outcome text,
  welcome_at timestamptz
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform private.require_email_administrator();
  return query
  select enrollment.id, sign_in.last_at, contact.contact_name,
    contact.contact_email, welcome.outcome, welcome.occurred_at
  from public.enrollments as enrollment
  left join public.enrollment_contacts as contact
    on contact.enrollment_id = enrollment.id
  left join lateral (
    select max(auth_user.last_sign_in_at) as last_at
    from public.user_accounts as account
    join auth.users as auth_user on auth_user.id = account.user_id
    where account.profile_id = enrollment.profile_id
  ) as sign_in on true
  left join (
    select distinct on (mail.enrollment_id)
      mail.enrollment_id, mail.outcome, mail.occurred_at
    from private.email_log('-infinity') as mail
    where mail.template = 'welcome'
    order by mail.enrollment_id, mail.occurred_at desc
  ) as welcome on welcome.enrollment_id = enrollment.id
  where enrollment.course_run_id = target_course_run_id
    and enrollment.status <> 'withdrawn';
end;
$$;

revoke all on function public.get_course_onboarding(uuid) from public, anon;
grant execute on function public.get_course_onboarding(uuid) to authenticated;

-- Flyttet eller avlyst samling går på tavla og på e-post. E-posten sier nå
-- også ny tid og nytt sted, ikke bare at noe er endret.
create or replace function private.announce_session_change(
  target_course_run_id uuid,
  actor_profile_id uuid,
  announcement_title text,
  announcement_body text,
  announcement_visible_until date,
  send_email boolean
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  announcement_id uuid;
begin
  if nullif(btrim(announcement_title), '') is null then return; end if;
  insert into public.course_announcements (
    course_run_id, author_profile_id, author_name, title, body, visible_until
  )
  values (
    target_course_run_id, actor_profile_id, 'Trenerutdanningen',
    left(btrim(announcement_title), 120), coalesce(announcement_body, ''),
    announcement_visible_until
  )
  returning id into announcement_id;

  if not send_email then return; end if;
  insert into public.outbox_events (event_type, idempotency_key, payload)
  select 'notification.email',
    'session_change:' || announcement_id::text || ':' || enrollment.id::text,
    jsonb_build_object(
      'template', 'session_change',
      'enrollmentId', enrollment.id,
      'detail', left(btrim(announcement_title), 120),
      'info', left(coalesce(announcement_body, ''), 2000),
      'path', '/student/tavle?kurs=' || target_course_run_id::text
        || '#' || announcement_id::text
    )
  from public.enrollments as enrollment
  where enrollment.course_run_id = target_course_run_id
    and enrollment.status = 'active';
end;
$$;
