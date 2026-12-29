-- Automatiske påminnelser på e-post (punkt 5).
-- Besluttet av Sivert 27.12.2026: påminnelser sendes automatisk, og studenten
-- kan skru dem av. Uten rad har studenten ikke valgt ennå, og får dem.

create table public.notification_preferences (
  profile_id uuid primary key references public.profiles(id) on delete cascade,
  reminder_emails boolean not null,
  updated_at timestamptz not null default now()
);

alter table public.notification_preferences enable row level security;
revoke all on table public.notification_preferences from anon, authenticated;
grant select on table public.notification_preferences to authenticated;
create policy notification_preferences_self_select
on public.notification_preferences for select to authenticated
using (profile_id = (select private.current_profile_id()));

create function public.set_reminder_emails(wants_reminders boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if private.current_profile_id() is null then
    raise exception using
      errcode = '42501', message = 'NOTIFICATION_PREFERENCE_FORBIDDEN';
  end if;
  insert into public.notification_preferences (profile_id, reminder_emails)
  values (private.current_profile_id(), wants_reminders)
  on conflict (profile_id) do update
  set reminder_emails = excluded.reminder_emails, updated_at = now();
end;
$$;

-- Køer påminnelsene som er aktuelle nå. Kjøres sammen med e-postjobben, og
-- nøklene gjør at hver påminnelse bare sendes én gang. En jobb som har stått,
-- tar igjen det den mangler.
--
-- Eksamen: 14 og 3 dager før fristen, bare når den ikke er levert.
-- Praksis: 30 og 7 dager før fristen, bare når den ikke er levert samlet.
-- Samling: 7 dager før.
create function public.enqueue_automatic_reminders(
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
begin
  -- Ingen skal få e-post fra oss om natta.
  if extract(hour from reminder_now at time zone 'Europe/Oslo')
    not between 8 and 19
  then
    return 0;
  end if;

  with recipients as (
    select enrollment.id as enrollment_id, enrollment.course_run_id,
      path.id as learning_path_id
    from public.enrollments as enrollment
    join public.course_runs as run
      on run.id = enrollment.course_run_id and run.status = 'active'
    left join public.learning_paths as path
      on path.course_run_id = run.id and path.status = 'published'
    left join public.notification_preferences as preference
      on preference.profile_id = enrollment.profile_id
    where enrollment.status = 'active'
      and coalesce(preference.reminder_emails, true)
      -- Den som aldri har logget inn, har ikke fått valget.
      and exists (
        select 1 from public.user_accounts as account
        where account.profile_id = enrollment.profile_id and account.is_active
      )
  ),
  missing as (
    select recipient.enrollment_id, recipient.course_run_id, activity.id,
      activity.title, activity.activity_type::text as kind,
      case when activity.activity_type = 'assignment'
        then (private.effective_assignment_deadline(
          recipient.enrollment_id, activity.id) at time zone 'Europe/Oslo')::date
        else practice.deadline_on
      end as due_on
    from recipients as recipient
    join public.activities as activity
      on activity.learning_path_id = recipient.learning_path_id
      and activity.required
      and activity.activity_type in ('assignment', 'practice')
    left join public.practice_definitions as practice
      on practice.activity_id = activity.id
    where not exists (
        select 1 from public.activity_completions as completion
        where completion.enrollment_id = recipient.enrollment_id
          and completion.activity_id = activity.id
          and private.activity_completion_is_active(completion.id)
      )
      and not exists (
        select 1 from public.assignment_submissions as submission
        where submission.enrollment_id = recipient.enrollment_id
          and submission.activity_id = activity.id
          and submission.status in ('submitted', 'approved', 'graded')
      )
      and not exists (
        select 1 from public.practice_submissions as submission
        where submission.enrollment_id = recipient.enrollment_id
          and submission.activity_id = activity.id
          and submission.status <> 'revision_required'
      )
  ),
  deadlines as (
    -- Flere eksamener med samme frist blir én e-post.
    select enrollment_id, course_run_id, kind, due_on,
      case when due_on - today <= (case kind when 'practice' then 7 else 3 end)
        then 'last' else 'first' end as stage,
      case kind when 'practice' then 'Praksis'
        else string_agg(title, ', ' order by title) end as detail
    from missing
    where due_on between today
      and today + (case kind when 'practice' then 30 else 14 end)
    group by enrollment_id, course_run_id, kind, due_on
  ),
  upcoming as (
    select recipient.enrollment_id, recipient.course_run_id, session.id,
      session.title, (session.starts_at at time zone 'Europe/Oslo')::date as day
    from recipients as recipient
    join public.course_sessions as session
      on session.course_run_id = recipient.course_run_id
      and session.is_required and session.session_type = 'regular'
    where (session.starts_at at time zone 'Europe/Oslo')::date
        between today + 1 and today + 7
      -- Samlingen er alt tatt på et annet kurs.
      and not exists (
        select 1 from public.attendance_records as attendance
        where attendance.enrollment_id = recipient.enrollment_id
          and attendance.session_id = session.id
          and attendance.present_minutes = attendance.planned_minutes
      )
  )
  insert into public.outbox_events (event_type, idempotency_key, payload)
  select 'notification.email',
    'deadline_reminder:' || enrollment_id || ':' || kind || ':' || due_on
      || ':' || stage,
    jsonb_build_object(
      'template', 'deadline_reminder',
      'enrollmentId', enrollment_id,
      'detail', detail,
      'dueDate', due_on,
      'path', case kind
        when 'practice' then '/student/practice?kurs='
        else '/student/assignments?kurs=' end || course_run_id
    )
  from deadlines
  union all
  select 'notification.email',
    'session_reminder:' || enrollment_id || ':' || id || ':' || day,
    jsonb_build_object(
      'template', 'session_reminder',
      'enrollmentId', enrollment_id,
      'detail', title,
      'dueDate', day,
      'path', '/student/sessions/' || id || '?kurs=' || course_run_id
    )
  from upcoming
  on conflict (idempotency_key) do nothing;

  get diagnostics queued = row_count;
  return queued;
end;
$$;

revoke all on function public.set_reminder_emails(boolean) from public, anon;
grant execute on function public.set_reminder_emails(boolean) to authenticated;
revoke all on function public.enqueue_automatic_reminders(timestamptz)
  from public, anon, authenticated;
grant execute on function public.enqueue_automatic_reminders(timestamptz)
  to service_role;
