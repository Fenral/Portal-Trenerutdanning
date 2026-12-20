-- «Send hele praksisen» går til veilederen først, så til kurslæreren.
--
-- Besluttet av Sivert 2026-12-20. Flyten:
--   * Deltakeren trykker «Send hele praksisen» når alle krav er godkjent og
--     totalen er nådd. Har veilederen ikke allerede bekreftet hele loggen,
--     lages en veilederlenke merket submits_practice, og loggen låses mens
--     den venter på veilederen.
--   * Når veilederen bekrefter loggen via lenken, sendes praksisen inn til
--     kurslæreren automatisk, i deltakerens navn.
--   * Deltakeren (eller kurslæreren) kan trekke lenken tilbake. Da åpnes
--     loggen igjen.
--
-- submit_practice er uendret utad: deltakeren kan fortsatt sende inn direkte
-- når veilederen allerede har bekreftet hele loggen. Selve innsendingen er
-- flyttet til private.create_practice_submission, så veiledersiden (som går
-- med tjenestenøkkelen, uten innlogget bruker) kan bruke den.

alter table public.practice_supervisor_links
  add column submits_practice boolean not null default false;

comment on column public.practice_supervisor_links.submits_practice is
  'Lenken ble laget av «Send hele praksisen»: når veilederen bekrefter loggen, sendes praksisen til kurslæreren.';

-- Hvorfor praksisen ikke kan sendes inn nå, eller null når den kan.
create function private.practice_submission_blocker(
  target_enrollment_id uuid,
  target_activity_id uuid
)
returns text
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  definition_record public.practice_definitions%rowtype;
  latest_status public.practice_submission_status;
  totals record;
begin
  select definition.* into definition_record
  from public.practice_definitions as definition
  where definition.activity_id = target_activity_id;

  if definition_record.activity_id is null then
    return 'PRACTICE_DEFINITION_MISSING';
  end if;

  select submission.status into latest_status
  from public.practice_submissions as submission
  where submission.enrollment_id = target_enrollment_id
    and submission.activity_id = target_activity_id
  order by submission.version_number desc
  limit 1;

  if latest_status is not null and latest_status <> 'revision_required' then
    return 'PRACTICE_SUBMISSION_STATE_INVALID';
  end if;

  select * into totals
  from private.practice_totals(target_enrollment_id, target_activity_id);

  if totals.planning_minutes > definition_record.max_planning_minutes then
    return 'PRACTICE_PLANNING_LIMIT_EXCEEDED:' ||
      (totals.planning_minutes - definition_record.max_planning_minutes)::text;
  end if;

  if totals.total_minutes < definition_record.required_minutes then
    return 'PRACTICE_MINUTES_MISSING:' ||
      (definition_record.required_minutes - totals.total_minutes)::text;
  end if;

  if private.practice_requirements_missing(target_enrollment_id, target_activity_id) > 0 then
    return 'PRACTICE_REQUIREMENTS_MISSING';
  end if;

  return null;
end;
$$;

-- Selve innsendingen, uten tilgangssjekk. Kalles av submit_practice (etter at
-- deltakeren er sjekket) og av veilederbekreftelsen. Innsendingen står alltid
-- på deltakeren som eier påmeldingen.
create function private.create_practice_submission(
  target_enrollment_id uuid,
  target_activity_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  enrollment_record public.enrollments%rowtype;
  activity_record public.activities%rowtype;
  definition_record public.practice_definitions%rowtype;
  latest_submission public.practice_submissions%rowtype;
  totals record;
  next_version integer;
  submission_id uuid;
  auto_approve_at timestamptz;
begin
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(
      target_enrollment_id::text || ':' || target_activity_id::text,
      0
    )
  );

  select enrollment.* into enrollment_record
  from public.enrollments as enrollment
  where enrollment.id = target_enrollment_id;

  if enrollment_record.id is null or enrollment_record.status <> 'active' then
    raise exception using errcode = '42501', message = 'PRACTICE_ACCESS_FORBIDDEN';
  end if;

  select activity.* into activity_record
  from public.activities as activity
  join public.learning_paths as learning_path
    on learning_path.id = activity.learning_path_id
    and learning_path.course_run_id = enrollment_record.course_run_id
  where activity.id = target_activity_id
    and activity.activity_type = 'practice';

  if activity_record.id is null then
    raise exception using errcode = '22023', message = 'PRACTICE_ACTIVITY_INVALID';
  end if;

  select definition.* into definition_record
  from public.practice_definitions as definition
  where definition.activity_id = target_activity_id;

  if definition_record.activity_id is null then
    raise exception using errcode = '22023', message = 'PRACTICE_DEFINITION_MISSING';
  end if;

  select submission.* into latest_submission
  from public.practice_submissions as submission
  where submission.enrollment_id = target_enrollment_id
    and submission.activity_id = target_activity_id
  order by submission.version_number desc
  limit 1
  for update;

  if latest_submission.id is not null
    and latest_submission.status <> 'revision_required'
  then
    raise exception using errcode = '55000', message = 'PRACTICE_SUBMISSION_STATE_INVALID';
  end if;

  select * into totals
  from private.practice_totals(target_enrollment_id, target_activity_id);

  if totals.planning_minutes > definition_record.max_planning_minutes then
    raise exception using
      errcode = '22023',
      message = 'PRACTICE_PLANNING_LIMIT_EXCEEDED:' ||
        (totals.planning_minutes - definition_record.max_planning_minutes)::text;
  end if;

  if totals.total_minutes < definition_record.required_minutes then
    raise exception using
      errcode = '22023',
      message = 'PRACTICE_MINUTES_MISSING:' ||
        (definition_record.required_minutes - totals.total_minutes)::text;
  end if;

  next_version := coalesce(latest_submission.version_number, 0) + 1;
  auto_approve_at := case
    when definition_record.approval_mode = 'auto_approve'
      then clock_timestamp() +
        pg_catalog.make_interval(hours => definition_record.auto_delay_hours)
    else null
  end;

  -- Kravene sjekkes av triggeren practice_submissions_require_requirements.
  insert into public.practice_submissions (
    enrollment_id, course_run_id, learning_path_id, activity_id,
    version_number, status, included_entry_ids, total_minutes,
    planning_minutes, delivery_minutes, approval_mode, auto_approve_at,
    submitted_by
  )
  values (
    target_enrollment_id, enrollment_record.course_run_id,
    activity_record.learning_path_id, target_activity_id, next_version,
    'submitted', totals.entry_ids, totals.total_minutes,
    totals.planning_minutes, totals.delivery_minutes,
    definition_record.approval_mode, auto_approve_at,
    enrollment_record.profile_id
  )
  returning id into submission_id;

  insert into public.practice_submission_events (
    submission_id, event_type, from_status, to_status, actor_profile_id
  )
  values (
    submission_id, 'submitted',
    case when latest_submission.id is null then null
      else latest_submission.status end,
    'submitted', enrollment_record.profile_id
  );

  insert into public.audit_events (
    actor_profile_id, action, entity_type, entity_id, after_data
  )
  values (
    enrollment_record.profile_id, 'practice.submitted', 'practice_submission',
    submission_id::text,
    jsonb_build_object(
      'activityId', target_activity_id,
      'versionNumber', next_version,
      'totalMinutes', totals.total_minutes,
      'planningMinutes', totals.planning_minutes,
      'approvalMode', definition_record.approval_mode,
      'autoApproveAt', auto_approve_at
    )
  );

  return jsonb_build_object(
    'submissionId', submission_id,
    'versionNumber', next_version,
    'status', 'submitted',
    'autoApproveAt', auto_approve_at
  );
end;
$$;

create or replace function public.submit_practice(
  target_enrollment_id uuid,
  target_activity_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.require_student_practice_access(
    target_enrollment_id,
    target_activity_id
  );
  return private.create_practice_submission(target_enrollment_id, target_activity_id);
end;
$$;

-- Åpen lenke fra «Send hele praksisen» som veilederen ikke har bekreftet
-- loggen på ennå.
create function private.practice_signoff_pending(
  target_enrollment_id uuid,
  target_activity_id uuid
)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.practice_supervisor_links as link
    where link.enrollment_id = target_enrollment_id
      and link.activity_id = target_activity_id
      and link.submits_practice
      and link.revoked_at is null
      and link.expires_at > now()
      and not exists (
        select 1
        from public.practice_supervisor_confirmations as confirmation
        where confirmation.link_id = link.id
          and confirmation.log_confirmed
      )
  )
$$;

-- Loggen er også låst mens den venter på veilederen: det veilederen ser og
-- bekrefter, er det kurslæreren får.
create or replace function private.require_practice_log_open(
  target_enrollment_id uuid,
  target_activity_id uuid
)
returns void
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if exists (
    select 1
    from public.practice_submissions as submission
    where submission.enrollment_id = target_enrollment_id
      and submission.activity_id = target_activity_id
      and submission.status <> 'revision_required'
      and submission.version_number = (
        select max(other.version_number)
        from public.practice_submissions as other
        where other.enrollment_id = target_enrollment_id
          and other.activity_id = target_activity_id
      )
  ) or private.practice_signoff_pending(target_enrollment_id, target_activity_id) then
    raise exception using errcode = '55000', message = 'PRACTICE_LOG_LOCKED';
  end if;
end;
$$;

-- «Send hele praksisen» når veilederen ikke har bekreftet hele loggen: lager
-- lenken (samme regler som create_practice_supervisor_link) og merker den.
create function public.request_practice_signoff(
  target_enrollment_id uuid,
  target_activity_id uuid,
  target_token_hash text,
  target_expires_at timestamptz
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  blocker text;
  link_result jsonb;
begin
  perform private.require_practice_owner_or_staff(target_enrollment_id, target_activity_id);

  if not exists (
    select 1 from public.enrollments as enrollment
    where enrollment.id = target_enrollment_id and enrollment.status = 'active'
  ) then
    raise exception using errcode = '42501', message = 'PRACTICE_ACCESS_FORBIDDEN';
  end if;

  blocker := private.practice_submission_blocker(target_enrollment_id, target_activity_id);
  if blocker is not null then
    raise exception using
      errcode = case when blocker = 'PRACTICE_SUBMISSION_STATE_INVALID'
        then '55000' else '22023' end,
      message = blocker;
  end if;

  link_result := public.create_practice_supervisor_link(
    target_enrollment_id, target_activity_id, target_token_hash, target_expires_at
  );

  update public.practice_supervisor_links
  set submits_practice = true
  where id = (link_result ->> 'linkId')::uuid;

  return link_result || jsonb_build_object('submitsPractice', true);
end;
$$;

-- Status: som før, og om den åpne lenken sender praksisen videre.
create or replace function public.get_practice_supervisor_status(
  target_enrollment_id uuid,
  target_activity_id uuid
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform private.require_practice_owner_or_staff(target_enrollment_id, target_activity_id);

  return jsonb_build_object(
    'activeLink', (
      select jsonb_build_object(
        'supervisorName', link.supervisor_name,
        'supervisorEmail', link.supervisor_email,
        'createdAt', link.created_at,
        'expiresAt', link.expires_at,
        'submitsPractice', link.submits_practice
      )
      from public.practice_supervisor_links as link
      where link.enrollment_id = target_enrollment_id
        and link.activity_id = target_activity_id
        and link.revoked_at is null
        and link.expires_at > now()
      order by link.created_at desc
      limit 1
    ),
    'signoffPending', private.practice_signoff_pending(
      target_enrollment_id, target_activity_id
    ),
    'confirmation', private.practice_supervisor_confirmation_json(
      target_enrollment_id, target_activity_id
    )
  );
end;
$$;

-- Veiledersiden får vite om bekreftelsen sender praksisen videre.
create or replace function public.get_practice_supervisor_view(target_token_hash text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  link_record public.practice_supervisor_links%rowtype;
  link_state text;
begin
  if target_token_hash is null or target_token_hash !~ '^[0-9a-f]{64}$' then
    return jsonb_build_object('state', 'invalid');
  end if;

  select state.state into link_state
  from private.practice_supervisor_link_state(target_token_hash) as state;

  if link_state is null then
    return jsonb_build_object('state', 'invalid');
  end if;

  if link_state <> 'valid' then
    return jsonb_build_object('state', link_state);
  end if;

  select link.* into link_record
  from public.practice_supervisor_links as link
  where link.token_hash = target_token_hash;

  return (
    select jsonb_build_object(
      'state', 'valid',
      'supervisorName', link_record.supervisor_name,
      'expiresAt', link_record.expires_at,
      'submitsPractice', link_record.submits_practice,
      'studentName', profile.display_name,
      'clubName', profile.club_name,
      'level', template.level,
      'courseTitle', course_run.title,
      'activityTitle', activity.title,
      'requiredMinutes', definition.required_minutes,
      'entries', coalesce((
        select jsonb_agg(
          jsonb_build_object(
            'id', entry.id,
            'occurredOn', entry.occurred_on,
            'minutes', entry.minutes,
            'category', entry.category,
            'theme', entry.description,
            'targetGroup', entry.target_group,
            'requirementTitle', requirement.title
          )
          order by entry.occurred_on desc, entry.created_at desc
        )
        from public.practice_entries as entry
        left join public.practice_requirements as requirement
          on requirement.id = entry.requirement_id
        where entry.enrollment_id = link_record.enrollment_id
          and entry.activity_id = link_record.activity_id
      ), '[]'::jsonb),
      'confirmation', private.practice_supervisor_confirmation_json(
        link_record.enrollment_id, link_record.activity_id
      )
    )
    from public.enrollments as enrollment
    join public.profiles as profile on profile.id = enrollment.profile_id
    join public.course_runs as course_run on course_run.id = enrollment.course_run_id
    join public.course_templates as template on template.id = course_run.template_id
    join public.practice_definitions as definition
      on definition.activity_id = link_record.activity_id
    join public.activities as activity on activity.id = link_record.activity_id
    where enrollment.id = link_record.enrollment_id
  );
end;
$$;

-- Bekreftelsen: som før, og sender praksisen til kurslæreren når lenken kom
-- fra «Send hele praksisen» og veilederen bekreftet loggen. Feiler
-- innsendingen (for eksempel fordi den alt er sendt), står bekreftelsen.
create or replace function public.confirm_practice_as_supervisor(
  target_token_hash text,
  target_supervisor_name text,
  target_log_confirmed boolean,
  target_session_observed boolean,
  target_observed_entry_id uuid,
  target_comment text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  link_record public.practice_supervisor_links%rowtype;
  link_state text;
  clean_name text := regexp_replace(
    btrim(coalesce(target_supervisor_name, '')), '\s+', ' ', 'g'
  );
  clean_comment text := nullif(btrim(coalesce(target_comment, '')), '');
  entry_count integer;
  entry_minutes integer;
  confirmation_id uuid;
  submitted boolean := false;
begin
  if target_token_hash is null or target_token_hash !~ '^[0-9a-f]{64}$' then
    raise exception using errcode = '42501', message = 'PRACTICE_SUPERVISOR_LINK_INVALID';
  end if;

  select link.* into link_record
  from public.practice_supervisor_links as link
  where link.token_hash = target_token_hash
  for update;

  select state.state into link_state
  from private.practice_supervisor_link_state(target_token_hash) as state;

  if link_record.id is null or link_state is distinct from 'valid' then
    raise exception using errcode = '42501', message = 'PRACTICE_SUPERVISOR_LINK_INVALID';
  end if;

  if char_length(clean_name) not between 2 and 120 then
    raise exception using errcode = '22023', message = 'PRACTICE_SUPERVISOR_NAME_INVALID';
  end if;

  if not coalesce(target_log_confirmed, false)
    and not coalesce(target_session_observed, false) then
    raise exception using errcode = '22023', message = 'PRACTICE_SUPERVISOR_NOTHING_CONFIRMED';
  end if;

  if clean_comment is not null and char_length(clean_comment) > 2000 then
    raise exception using errcode = '22023', message = 'PRACTICE_SUPERVISOR_COMMENT_TOO_LONG';
  end if;

  if target_observed_entry_id is not null then
    if not coalesce(target_session_observed, false) or not exists (
      select 1 from public.practice_entries as entry
      where entry.id = target_observed_entry_id
        and entry.enrollment_id = link_record.enrollment_id
        and entry.activity_id = link_record.activity_id
    ) then
      raise exception using errcode = '22023', message = 'PRACTICE_SUPERVISOR_ENTRY_INVALID';
    end if;
  end if;

  select count(*)::integer, coalesce(sum(entry.minutes), 0)::integer
  into entry_count, entry_minutes
  from public.practice_entries as entry
  where entry.enrollment_id = link_record.enrollment_id
    and entry.activity_id = link_record.activity_id;

  insert into public.practice_supervisor_confirmations (
    link_id, enrollment_id, activity_id, supervisor_name, log_confirmed,
    session_observed, observed_entry_id, comment, confirmed_entry_count,
    confirmed_minutes
  )
  values (
    link_record.id, link_record.enrollment_id, link_record.activity_id,
    clean_name, coalesce(target_log_confirmed, false),
    coalesce(target_session_observed, false), target_observed_entry_id,
    clean_comment, entry_count, entry_minutes
  )
  returning id into confirmation_id;

  insert into public.audit_events (
    actor_profile_id, action, entity_type, entity_id, after_data
  )
  values (
    null, 'practice.supervisor_confirmed', 'practice_supervisor_confirmation',
    confirmation_id::text,
    jsonb_build_object(
      'enrollmentId', link_record.enrollment_id,
      'linkId', link_record.id,
      'logConfirmed', coalesce(target_log_confirmed, false),
      'sessionObserved', coalesce(target_session_observed, false),
      'entryCount', entry_count
    )
  );

  if link_record.submits_practice and coalesce(target_log_confirmed, false) then
    begin
      perform private.create_practice_submission(
        link_record.enrollment_id, link_record.activity_id
      );
      submitted := true;
    exception when others then
      submitted := false;
    end;
  end if;

  return jsonb_build_object(
    'confirmationId', confirmation_id,
    'submitted', submitted
  );
end;
$$;

revoke all on function private.practice_submission_blocker(uuid, uuid)
  from public, anon, authenticated;
revoke all on function private.create_practice_submission(uuid, uuid)
  from public, anon, authenticated;
revoke all on function private.practice_signoff_pending(uuid, uuid)
  from public, anon, authenticated;

revoke all on function public.request_practice_signoff(uuid, uuid, text, timestamptz)
  from public, anon;
grant execute on function public.request_practice_signoff(uuid, uuid, text, timestamptz)
  to authenticated;
