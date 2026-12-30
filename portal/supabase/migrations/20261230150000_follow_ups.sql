-- Ingen blir stående uten beskjed (mål 5 i tiltakslista, 30.12.2026).
--
-- Tallene under er Claudes forslag. Sivert har bedt om at reglene bygges, men
-- har ikke bekreftet tallene:
--   * Deltakeren får én e-post når en frist har gått ut uten levering, første
--     morgen etter. Den kan slås av sammen med de andre påminnelsene.
--   * Mentoren purres én gang, sju dager etter at praksisen ble sendt. Etter
--     fjorten dager uten svar står saken under «Krever handling».
--   * Kurslæreren får én e-post per samling når oppmøtet ikke er ført dagen
--     etter.
--   * E-posten til mentoren går gjennom køen. Feiler den, ligger praksisen
--     fortsatt hos mentoren, og administrator ser e-posten som ikke kom fram.
--   * «Krever handling» får fire nye signaler: mentor som ikke svarer,
--     deltakere som aldri har logget inn, kurs uten kurslærer og oppmøte
--     under 80 %.

alter table public.practice_supervisor_links
  add column emailed_at timestamptz;
comment on column public.practice_supervisor_links.emailed_at is
  'Sist e-posten med lenken gikk til mentoren. Null når lenken bare er vist i demoen.';

-- Legger e-posten til mentoren i køen. Kalles med tjenestenøkkelen rett etter
-- at deltakeren har sendt praksisen. Hver bestilling er en ny e-post.
create function public.queue_practice_mentor_email(target_link_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.outbox_events (event_type, idempotency_key, payload)
  select 'notification.email',
    'mentor_signoff:' || link.id::text || ':'
      || extract(epoch from clock_timestamp())::text,
    jsonb_build_object(
      'template', 'mentor_signoff',
      'linkId', link.id,
      'enrollmentId', link.enrollment_id
    )
  from public.practice_supervisor_links as link
  where link.id = target_link_id
    and link.submits_practice
    and link.revoked_at is null;
  if not found then
    raise exception using
      errcode = '22023', message = 'PRACTICE_SUPERVISOR_LINK_INVALID';
  end if;
end;
$$;
revoke all on function public.queue_practice_mentor_email(uuid)
  from public, anon, authenticated;
grant execute on function public.queue_practice_mentor_email(uuid)
  to service_role;

-- Det e-postjobben trenger for å skrive til mentoren. Null når e-posten ikke
-- lenger trengs: lenken er sperret eller utløpt, eller mentoren har svart.
create function public.get_practice_mentor_mail(target_link_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'supervisorName', link.supervisor_name,
    'supervisorEmail', link.supervisor_email,
    'studentName', profile.display_name,
    'expiresAt', link.expires_at
  )
  from public.practice_supervisor_links as link
  join public.enrollments as enrollment on enrollment.id = link.enrollment_id
  join public.profiles as profile on profile.id = enrollment.profile_id
  where link.id = target_link_id
    and link.submits_practice
    and link.revoked_at is null
    and link.expires_at > now()
    and enrollment.status = 'active'
    and not exists (
      select 1 from public.practice_supervisor_confirmations as confirmation
      where confirmation.link_id = link.id
    )
$$;
revoke all on function public.get_practice_mentor_mail(uuid)
  from public, anon, authenticated;
grant execute on function public.get_practice_mentor_mail(uuid)
  to service_role;

-- Gjør lenken i e-posten gyldig etter at e-posten er sendt. Lenken mentoren
-- hadde fra før, slutter å virke.
create function public.mark_practice_link_emailed(
  target_link_id uuid,
  target_token_hash text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.practice_supervisor_links
  set token_hash = target_token_hash, emailed_at = now()
  where id = target_link_id and revoked_at is null;
  if not found then
    raise exception using
      errcode = '22023', message = 'PRACTICE_SUPERVISOR_LINK_INVALID';
  end if;
end;
$$;
revoke all on function public.mark_practice_link_emailed(uuid, text)
  from public, anon, authenticated;
grant execute on function public.mark_practice_link_emailed(uuid, text)
  to service_role;

-- Køer beskjedene om det som har stoppet opp. Kjøres sammen med e-postjobben.
-- Nøklene gjør at hver sak gir én e-post per person. Bare saker fra de siste
-- tre dagene tas med, så en jobb som har stått, ikke sender gamle saker.
create function public.enqueue_follow_ups(
  reminder_now timestamptz default now()
)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  today date := (reminder_now at time zone 'Europe/Oslo')::date;
  queued integer;
  total integer := 0;
begin
  -- Ingen skal få e-post fra oss om natta.
  if extract(hour from reminder_now at time zone 'Europe/Oslo')
    not between 8 and 19
  then
    return 0;
  end if;

  -- Deltakeren: fristen gikk ut uten levering.
  with recipients as (
    select enrollment.id as enrollment_id, enrollment.course_run_id,
      path.id as learning_path_id
    from public.enrollments as enrollment
    join public.course_runs as run
      on run.id = enrollment.course_run_id and run.status = 'active'
    join public.learning_paths as path
      on path.course_run_id = run.id and path.status = 'published'
    left join public.notification_preferences as preference
      on preference.profile_id = enrollment.profile_id
    where enrollment.status = 'active'
      and coalesce(preference.reminder_emails, true)
      and exists (
        select 1 from public.user_accounts as account
        where account.profile_id = enrollment.profile_id and account.is_active
      )
  ),
  lapsed as (
    select recipient.enrollment_id, recipient.course_run_id, activity.title,
      activity.activity_type::text as kind,
      (passed.deadline at time zone 'Europe/Oslo')::date as passed_on,
      state.exhausted,
      (state.deadline at time zone 'Europe/Oslo')::date as next_on
    from recipients as recipient
    join public.activities as activity
      on activity.learning_path_id = recipient.learning_path_id
      and activity.required
      and activity.activity_type in ('assignment', 'practice')
    cross join lateral private.attempt_state(
      recipient.enrollment_id, activity.id, reminder_now) as state
    cross join lateral (
      select item.deadline, item.number
      from unnest(state.deadlines) with ordinality as item(deadline, number)
      where item.deadline < reminder_now
      order by item.deadline desc
      limit 1
    ) as passed
    -- Forsøket deltakeren sto på da fristen gikk ut. Var det alt brukt på en
    -- levering, er det ikke fristen som har stoppet noe.
    cross join lateral private.attempt_state(
      recipient.enrollment_id, activity.id,
      passed.deadline - interval '1 second') as before
    where passed.deadline >= reminder_now - interval '3 days'
      and not state.pending
      and before.attempt = passed.number
      and not exists (
        select 1 from public.activity_completions as completion
        where completion.enrollment_id = recipient.enrollment_id
          and completion.activity_id = activity.id
          and private.activity_completion_is_active(completion.id)
      )
  )
  insert into public.outbox_events (event_type, idempotency_key, payload)
  -- Flere eksamener med samme frist blir én e-post.
  select 'notification.email',
    'deadline_passed:' || enrollment_id || ':' || kind || ':' || passed_on,
    jsonb_strip_nulls(jsonb_build_object(
      'template', 'deadline_passed',
      'enrollmentId', enrollment_id,
      'detail', case kind when 'practice' then 'Praksis'
        else string_agg(title, ', ' order by title) end,
      'dueDate', passed_on,
      'nextDueDate', case when bool_or(exhausted) then null
        else min(next_on) end,
      'exhausted', bool_or(exhausted),
      'path', case kind
        when 'practice' then '/student/practice?kurs='
        else '/student/assignments?kurs=' end || course_run_id
    ))
  from lapsed
  group by enrollment_id, course_run_id, kind, passed_on
  on conflict (idempotency_key) do nothing;
  get diagnostics queued = row_count;
  total := total + queued;

  -- Mentoren: har hatt praksisen i sju dager uten å svare. Én purring per
  -- innsending. Lenker som bare er vist i demoen, har ingen e-post å purre på.
  insert into public.outbox_events (event_type, idempotency_key, payload)
  select 'notification.email', 'mentor_reminder:' || link.id::text,
    jsonb_build_object(
      'template', 'mentor_reminder',
      'linkId', link.id,
      'enrollmentId', link.enrollment_id
    )
  from public.practice_supervisor_links as link
  join public.enrollments as enrollment
    on enrollment.id = link.enrollment_id and enrollment.status = 'active'
  where link.submits_practice
    and link.revoked_at is null
    and link.expires_at > reminder_now + interval '1 day'
    and link.emailed_at <= reminder_now - interval '7 days'
    and not exists (
      select 1 from public.practice_supervisor_confirmations as confirmation
      where confirmation.link_id = link.id
    )
  on conflict (idempotency_key) do nothing;
  get diagnostics queued = row_count;
  total := total + queued;

  -- Kurslæreren: samlingen var i går eller før, og noen mangler oppmøte.
  insert into public.outbox_events (event_type, idempotency_key, payload)
  select distinct 'notification.email',
    'attendance_reminder:' || session.id::text || ':'
      || assignment.profile_id::text,
    jsonb_build_object(
      'template', 'attendance_reminder',
      'courseRunId', run.id,
      'recipientProfileId', assignment.profile_id,
      'sessionId', session.id,
      'detail', session.title,
      'dueDate', (session.ends_at at time zone 'Europe/Oslo')::date,
      'path', '/teacher/attendance?kurs=' || run.id::text
    )
  from public.course_sessions as session
  join public.course_runs as run
    on run.id = session.course_run_id and run.status = 'active'
  join public.role_assignments as assignment
    on assignment.role in ('course_teacher', 'course_lead')
    and assignment.revoked_at is null
    and (assignment.course_run_id = run.id
      or assignment.course_template_id = run.template_id)
  where session.session_type = 'regular'
    and session.is_required
    and (session.ends_at at time zone 'Europe/Oslo')::date
      between today - 3 and today - 1
    and exists (
      select 1 from public.user_accounts as account
      where account.profile_id = assignment.profile_id and account.is_active
    )
    and exists (
      select 1 from public.enrollments as enrollment
      where enrollment.course_run_id = run.id
        and enrollment.status = 'active'
        and not exists (
          select 1 from public.attendance_records as attendance
          where attendance.enrollment_id = enrollment.id
            and attendance.session_id = session.id
        )
    )
  on conflict (idempotency_key) do nothing;
  get diagnostics queued = row_count;
  return total + queued;
end;
$$;
revoke all on function public.enqueue_follow_ups(timestamptz)
  from public, anon, authenticated;
grant execute on function public.enqueue_follow_ups(timestamptz)
  to service_role;

-- Sakene administrator må se, ut over dem oversikten alt viser. Én rad per
-- deltaker for mentor som ikke svarer, ellers én rad per kurs med antall.
create function public.list_admin_attention()
returns table (
  kind text,
  course_run_id uuid,
  course_title text,
  enrollment_id uuid,
  participant_name text,
  item_count integer
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  today date := (now() at time zone 'Europe/Oslo')::date;
begin
  if not private.is_administrator() then
    raise exception using errcode = '42501', message = 'ADMIN_ATTENTION_FORBIDDEN';
  end if;

  return query
  -- Mentoren har hatt praksisen i fjorten dager uten å svare.
  select 'mentor_silent', run.id, run.title, enrollment.id,
    profile.display_name, 1
  from public.practice_supervisor_links as link
  join public.enrollments as enrollment
    on enrollment.id = link.enrollment_id and enrollment.status = 'active'
  join public.course_runs as run
    on run.id = enrollment.course_run_id and run.status = 'active'
  join public.profiles as profile on profile.id = enrollment.profile_id
  where link.submits_practice
    and link.revoked_at is null
    and link.expires_at > now()
    and link.created_at <= now() - interval '14 days'
    and not exists (
      select 1 from public.practice_supervisor_confirmations as confirmation
      where confirmation.link_id = link.id
    )

  union all
  -- Velkomst-e-posten kom fram for fjorten dager siden, og deltakeren har
  -- fortsatt ikke logget inn. Påminnelsen etter sju dager er da alt sendt.
  select 'never_signed_in', run.id, run.title, null::uuid, null::text,
    count(distinct enrollment.id)::integer
  from public.outbox_events as welcome
  join public.notification_deliveries as delivery
    on delivery.outbox_event_id = welcome.id
    and delivery.provider_message_id not like 'not-sent:%'
  join public.enrollments as enrollment
    on enrollment.id::text = welcome.payload ->> 'enrollmentId'
    and enrollment.status = 'active'
  join public.course_runs as run
    on run.id = enrollment.course_run_id
    and run.status = 'active' and run.ends_on >= today
  where welcome.event_type = 'notification.email'
    and welcome.payload ->> 'template' = 'welcome'
    and welcome.status = 'delivered'
    and welcome.delivered_at <= now() - interval '14 days'
    and not private.has_signed_in(enrollment.profile_id)
  group by run.id, run.title

  union all
  select 'no_teacher', run.id, run.title, null::uuid, null::text, 1
  from public.course_runs as run
  where run.status = 'active' and run.ends_on >= today
    and not exists (
      select 1 from public.role_assignments as assignment
      where assignment.role in ('course_teacher', 'course_lead')
        and assignment.revoked_at is null
        and (assignment.course_run_id = run.id
          or assignment.course_template_id = run.template_id)
    )

  union all
  -- Samme utvalg som kravet: obligatoriske, vanlige samlinger som er ført.
  select 'low_attendance', run.id, run.title, null::uuid, null::text,
    count(*)::integer
  from (
    select enrollment.id, enrollment.course_run_id
    from public.enrollments as enrollment
    join public.attendance_records as attendance
      on attendance.enrollment_id = enrollment.id
    join public.course_sessions as session
      on session.id = attendance.session_id
      and session.course_run_id = attendance.course_run_id
      and session.is_required and session.session_type = 'regular'
    where enrollment.status = 'active'
      and not exists (
        select 1 from public.completion_overrides as completion_override
        where completion_override.enrollment_id = enrollment.id
          and completion_override.gate_code = 'attendance'
      )
    group by enrollment.id, enrollment.course_run_id
    having sum(attendance.present_minutes)::numeric
      < 0.8 * sum(attendance.planned_minutes)
  ) as low
  join public.course_runs as run
    on run.id = low.course_run_id and run.status = 'active'
  group by run.id, run.title;
end;
$$;
revoke all on function public.list_admin_attention() from public, anon;
grant execute on function public.list_admin_attention() to authenticated;

-- E-post til mentoren står i loggen med mentoren som mottaker, og e-post til
-- kurslæreren står med kurset. En e-post som har feilet, vises som feilet fra
-- første forsøk, ikke først når køen har gitt opp etter noen timer.
CREATE OR REPLACE FUNCTION private.email_log(since timestamp with time zone)
 RETURNS TABLE(event_id uuid, template text, enrollment_id uuid, recipient_name text, recipient_email text, outcome text, occurred_at timestamp with time zone)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
as $$
  with mail as (
    select event.id, event.status, event.created_at, event.delivered_at,
      event.last_error_code, delivery.provider_message_id,
      case when event.event_type = 'invitation.email' then 'invitation'
        else event.payload ->> 'template' end as template,
      enrollment.id as enrollment_id,
      case
        when event.event_type = 'invitation.email' then invitation.normalized_email
        when event.payload ->> 'template' = 'welcome_contact'
          then coalesce(contact.contact_name, contact.contact_email)
        when mentor_link.id is not null then mentor_link.supervisor_name
        else profile.display_name
      end as recipient_name,
      case
        when event.event_type = 'invitation.email' then invitation.normalized_email
        when event.payload ->> 'template' = 'welcome_contact'
          then contact.contact_email
        when mentor_link.id is not null then mentor_link.supervisor_email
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
    left join public.practice_supervisor_links as mentor_link
      on event.payload ->> 'template' in ('mentor_signoff', 'mentor_reminder')
      and mentor_link.id::text = event.payload ->> 'linkId'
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
      -- Et forsøk som feilet, vises med en gang, også mens køen prøver igjen.
      when status = 'failed'
        or (status = 'pending' and last_error_code is not null) then 'failed'
      when status in ('pending', 'processing') then 'queued'
      when bounced_at is not null then 'bounced'
      when provider_message_id = 'not-sent:expired' then 'expired'
      when provider_message_id like 'not-sent:%' then 'cancelled'
      else 'sent'
    end,
    coalesce(bounced_at, delivered_at, created_at)
  from attributed;
$$;

CREATE OR REPLACE FUNCTION public.list_undelivered_emails()
 RETURNS TABLE(event_id uuid, template text, course_run_id uuid, course_title text, enrollment_id uuid, recipient_name text, recipient_email text, outcome text, occurred_at timestamp with time zone)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
as $$
begin
  perform private.require_email_administrator();
  return query
  select mail.event_id, mail.template, run.id, run.title, mail.enrollment_id,
    mail.recipient_name, mail.recipient_email, mail.outcome, mail.occurred_at
  from private.email_log(now() - interval '60 days') as mail
  left join public.outbox_events as event on event.id = mail.event_id
  left join public.enrollments as enrollment on enrollment.id = mail.enrollment_id
  left join public.course_runs as run
    on run.id::text = coalesce(
      enrollment.course_run_id::text, event.payload ->> 'courseRunId')
  where mail.outcome in ('failed', 'bounced', 'expired')
  order by mail.occurred_at desc
  limit 500;
end;
$$;
