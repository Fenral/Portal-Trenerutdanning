-- Mentoren i klubben godkjenner praksisen (Sivert 29.12.2026).
--
-- Avløser «Veileder først, så kurslærer» fra 20.12:
--   * Deltakeren fører økter og merker hvert arbeidskrav som ferdig selv.
--   * Når alt er ferdig, sendes hele praksisen til mentoren på e-post.
--   * Mentoren svarer «Jeg godkjenner» eller «Jeg godkjenner ikke» med
--     fritekst. Praksisen teller først når mentoren har godkjent.
--   * Kurslæreren ser alt, men godkjenner ikke. Administrator kan godkjenne
--     og underkjenne selv, også når mentoren ikke svarer.
--   * Mentoren kommer fra påmeldingslista. Mangler hen der, fører deltakeren
--     hen opp selv. Etterpå er det bare kurslærer og administrator som kan
--     bytte. Deltakeren får aldri tak i lenken: da kunne hen godkjent seg selv.
--
-- Tabellene og funksjonene heter fortsatt practice_supervisor.

alter table public.practice_supervisor_confirmations
  add column decision text
    constraint practice_supervisor_confirmations_decision_valid
    check (decision in ('approved', 'declined')),
  add constraint practice_supervisor_confirmations_decline_reason
    check (decision is distinct from 'declined' or comment is not null),
  drop constraint practice_supervisor_confirmations_something_confirmed,
  add constraint practice_supervisor_confirmations_something_confirmed
    check (decision is not null or log_confirmed or session_observed);

alter table public.practice_supervisors
  add column added_by_student boolean not null default false;
comment on column public.practice_supervisors.added_by_student is
  'Deltakeren førte opp mentoren selv. Vises for administrator.';

comment on column public.practice_supervisor_confirmations.decision is
  'Mentorens svar på hele praksisen. Null for bekreftelser fra før 29.12.2026.';

-- Lenker som bare ba om en bekreftelse underveis, brukes ikke lenger.
update public.practice_supervisor_links set revoked_at = now()
where revoked_at is null and not submits_practice;

-- Bare administrator (og mentoren, uten innlogging) kan avgjøre praksis.
create trigger practice_submission_events_require_administrator
before insert on public.practice_submission_events
for each row when (new.event_type <> 'submitted')
execute function private.require_administrator_for_assessment();

create trigger practice_requirement_events_require_administrator
before insert on public.practice_requirement_events
for each row when (new.status <> 'submitted')
execute function private.require_administrator_for_assessment();

-- «submitted» på et arbeidskrav betyr nå at deltakeren har merket det som
-- ferdig, og det er nok til å sende hele praksisen.
CREATE OR REPLACE FUNCTION private.practice_requirements_missing(target_enrollment_id uuid, target_activity_id uuid)
 RETURNS integer
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $$
  select
    (
      select count(*)::integer
      from public.practice_requirements as requirement
      left join lateral private.practice_requirement_latest(
        target_enrollment_id, requirement.id
      ) as latest on true
      where requirement.activity_id = target_activity_id
        and requirement.kind = 'mandatory'
        and (latest.status is null or latest.status = 'revision_required')
    )
    + greatest(
      0,
      coalesce((
        select definition.electives_required
        from public.practice_definitions as definition
        where definition.activity_id = target_activity_id
      ), 0)
      - (
        select count(*)::integer
        from public.practice_requirements as requirement
        join public.practice_elective_choices as choice
          on choice.requirement_id = requirement.id
          and choice.enrollment_id = target_enrollment_id
        join lateral private.practice_requirement_latest(
          target_enrollment_id, requirement.id
        ) as latest on true
        where requirement.activity_id = target_activity_id
          and requirement.kind = 'elective'
          and latest.status in ('submitted', 'approved')
      )
    )
$$;

-- Et ferdig krav låser ikke loggen lenger: sier mentoren nei, må deltakeren
-- kunne føre mer. Loggen er låst når praksisen ligger hos mentoren.
CREATE OR REPLACE FUNCTION public.log_practice_session(target_enrollment_id uuid, target_activity_id uuid, target_occurred_on date, target_minutes integer, target_category text, target_theme text, target_group text, target_requirement_id uuid, target_idempotency_key uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $$
declare
  access_record jsonb;
  requirement_record public.practice_requirements%rowtype;
  existing_entry public.practice_entries%rowtype;
  parsed_category public.practice_category;
  entry_id uuid;
begin
  access_record := private.require_student_practice_access(
    target_enrollment_id,
    target_activity_id
  );

  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(
      target_enrollment_id::text || ':' || target_activity_id::text,
      0
    )
  );

  select entry.* into existing_entry
  from public.practice_entries as entry
  where entry.enrollment_id = target_enrollment_id
    and entry.activity_id = target_activity_id
    and entry.idempotency_key = target_idempotency_key;

  if existing_entry.id is not null then
    return jsonb_build_object('entryId', existing_entry.id);
  end if;

  perform private.require_practice_log_open(target_enrollment_id, target_activity_id);

  if target_minutes is null or target_minutes <= 0 or target_minutes > 24 * 60 then
    raise exception using errcode = '22023', message = 'PRACTICE_ENTRY_MINUTES_INVALID';
  end if;

  if target_occurred_on is null or target_occurred_on > current_date then
    raise exception using errcode = '22023', message = 'PRACTICE_ENTRY_DATE_INVALID';
  end if;

  if char_length(btrim(coalesce(target_theme, ''))) < 2 then
    raise exception using errcode = '22023', message = 'PRACTICE_ENTRY_THEME_REQUIRED';
  end if;

  if char_length(btrim(coalesce(target_group, ''))) < 2 then
    raise exception using errcode = '22023', message = 'PRACTICE_ENTRY_GROUP_REQUIRED';
  end if;

  begin
    parsed_category := target_category::public.practice_category;
  exception when invalid_text_representation then
    raise exception using errcode = '22023', message = 'PRACTICE_ENTRY_CATEGORY_INVALID';
  end;

  if target_requirement_id is not null then
    requirement_record := private.require_practice_requirement(
      target_activity_id,
      target_requirement_id
    );

    if requirement_record.kind = 'elective' and not exists (
      select 1 from public.practice_elective_choices as choice
      where choice.enrollment_id = target_enrollment_id
        and choice.requirement_id = target_requirement_id
    ) then
      raise exception using errcode = '55000', message = 'PRACTICE_ELECTIVE_NOT_CHOSEN';
    end if;
  end if;

  insert into public.practice_entries (
    enrollment_id, course_run_id, learning_path_id, activity_id, occurred_on,
    minutes, category, description, idempotency_key, created_by,
    requirement_id, target_group
  )
  values (
    target_enrollment_id,
    (access_record ->> 'courseRunId')::uuid,
    (access_record ->> 'learningPathId')::uuid,
    target_activity_id,
    target_occurred_on,
    target_minutes,
    parsed_category,
    btrim(target_theme),
    target_idempotency_key,
    (access_record ->> 'profileId')::uuid,
    target_requirement_id,
    btrim(target_group)
  )
  returning id into entry_id;

  insert into public.audit_events (actor_profile_id, action, entity_type, entity_id, after_data)
  values (
    (access_record ->> 'profileId')::uuid,
    'practice.entry_added',
    'practice_entry',
    entry_id::text,
    jsonb_build_object(
      'enrollmentId', target_enrollment_id,
      'activityId', target_activity_id,
      'minutes', target_minutes,
      'category', parsed_category,
      'requirementId', target_requirement_id
    )
  );

  return jsonb_build_object('entryId', entry_id);
end;
$$;

CREATE OR REPLACE FUNCTION public.save_practice_session_reflection(target_entry_id uuid, target_plan text, target_evaluation text, target_planning_minutes integer, target_idempotency_key uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $$
declare
  access_record jsonb;
  session_record public.practice_entries%rowtype;
  clean_plan text := nullif(btrim(coalesce(target_plan, '')), '');
  clean_evaluation text := nullif(btrim(coalesce(target_evaluation, '')), '');
  planning_entry_id uuid;
begin
  select entry.* into session_record
  from public.practice_entries as entry
  where entry.id = target_entry_id;

  if session_record.id is null then
    raise exception using errcode = '42501', message = 'PRACTICE_ACCESS_FORBIDDEN';
  end if;

  access_record := private.require_student_practice_access(
    session_record.enrollment_id,
    session_record.activity_id
  );

  if session_record.category <> 'delivery' then
    raise exception using errcode = '22023', message = 'PRACTICE_REFLECTION_NOT_SESSION';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(
      session_record.enrollment_id::text || ':' || session_record.activity_id::text,
      0
    )
  );

  perform private.require_practice_log_open(
    session_record.enrollment_id,
    session_record.activity_id
  );

  if char_length(coalesce(clean_plan, '')) > 4000
    or char_length(coalesce(clean_evaluation, '')) > 4000
  then
    raise exception using errcode = '22023', message = 'PRACTICE_REFLECTION_TOO_LONG';
  end if;

  if target_planning_minutes is not null
    and (target_planning_minutes < 0 or target_planning_minutes > 24 * 60)
  then
    raise exception using errcode = '22023', message = 'PRACTICE_ENTRY_MINUTES_INVALID';
  end if;

  if clean_plan is null and clean_evaluation is null then
    delete from public.practice_session_reflections
    where entry_id = session_record.id;
  else
    insert into public.practice_session_reflections (
      entry_id, plan, evaluation, updated_by, updated_at
    )
    values (
      session_record.id,
      clean_plan,
      clean_evaluation,
      (access_record ->> 'profileId')::uuid,
      now()
    )
    on conflict (entry_id) do update
      set plan = excluded.plan,
          evaluation = excluded.evaluation,
          updated_by = excluded.updated_by,
          updated_at = excluded.updated_at;
  end if;

  if coalesce(target_planning_minutes, 0) > 0
    and target_idempotency_key is not null
    and not exists (
      select 1 from public.practice_entries as entry
      where entry.enrollment_id = session_record.enrollment_id
        and entry.activity_id = session_record.activity_id
        and entry.idempotency_key = target_idempotency_key
    )
  then
    insert into public.practice_entries (
      enrollment_id, course_run_id, learning_path_id, activity_id, occurred_on,
      minutes, category, description, idempotency_key, created_by,
      requirement_id, target_group, session_entry_id
    )
    values (
      session_record.enrollment_id,
      session_record.course_run_id,
      session_record.learning_path_id,
      session_record.activity_id,
      session_record.occurred_on,
      target_planning_minutes,
      'planning',
      left('Planlegging og evaluering: ' || session_record.description, 2000),
      target_idempotency_key,
      (access_record ->> 'profileId')::uuid,
      session_record.requirement_id,
      session_record.target_group,
      session_record.id
    )
    returning id into planning_entry_id;
  end if;

  insert into public.audit_events (actor_profile_id, action, entity_type, entity_id, after_data)
  values (
    (access_record ->> 'profileId')::uuid,
    'practice.session_reflection_saved',
    'practice_entry',
    session_record.id::text,
    jsonb_build_object(
      'hasPlan', clean_plan is not null,
      'hasEvaluation', clean_evaluation is not null,
      'planningEntryId', planning_entry_id,
      'planningMinutes', coalesce(target_planning_minutes, 0)
    )
  );

  return jsonb_build_object(
    'entryId', session_record.id,
    'planningEntryId', planning_entry_id
  );
end;
$$;

-- Innsendingen får tidspunktet deltakeren sendte praksisen, ikke da mentoren
-- svarte: en treg mentor skal ikke koste deltakeren fristen.
drop function private.create_practice_submission(uuid, uuid);
CREATE OR REPLACE FUNCTION private.create_practice_submission(target_enrollment_id uuid, target_activity_id uuid, sent_at timestamp with time zone DEFAULT now())
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $$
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
    submitted_by, submitted_at
  )
  values (
    target_enrollment_id, enrollment_record.course_run_id,
    activity_record.learning_path_id, target_activity_id, next_version,
    'submitted', totals.entry_ids, totals.total_minutes,
    totals.planning_minutes, totals.delivery_minutes,
    definition_record.approval_mode, auto_approve_at,
    enrollment_record.profile_id, sent_at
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
revoke all on function private.create_practice_submission(uuid, uuid, timestamptz)
  from public, anon, authenticated;

-- Venter på mentoren til hen har svart, enten svaret er ja eller nei.
CREATE OR REPLACE FUNCTION private.practice_signoff_pending(target_enrollment_id uuid, target_activity_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $$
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
      )
  )
$$;

CREATE OR REPLACE FUNCTION private.attempt_state(target_enrollment_id uuid, target_activity_id uuid, at_time timestamp with time zone DEFAULT now())
 RETURNS TABLE(attempt smallint, deadline timestamp with time zone, deadlines timestamp with time zone[], pending boolean, exhausted boolean)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $$
declare
  next_attempt integer := 1;
  last_attempt integer := 0;
  delivered_at timestamptz;
begin
  deadlines := private.attempt_deadlines(target_enrollment_id, target_activity_id);
  if deadlines is null then return; end if;

  pending := exists (
      select 1 from public.assignment_submissions as submission
      where submission.enrollment_id = target_enrollment_id
        and submission.activity_id = target_activity_id
        and submission.status in ('submitted', 'approved', 'graded')
    ) or exists (
      select 1 from public.practice_submissions as submission
      where submission.enrollment_id = target_enrollment_id
        and submission.activity_id = target_activity_id
        and submission.status <> 'revision_required'
        and submission.version_number = (
          select max(other.version_number)
          from public.practice_submissions as other
          where other.enrollment_id = target_enrollment_id
            and other.activity_id = target_activity_id
        )
    ) or private.practice_signoff_pending(target_enrollment_id, target_activity_id);

  for delivered_at in
    select version.submitted_at
    from public.assignment_submissions as submission
    join public.assignment_submission_versions as version
      on version.submission_id = submission.id
    where submission.enrollment_id = target_enrollment_id
      and submission.activity_id = target_activity_id
    union all
    select submission.submitted_at
    from public.practice_submissions as submission
    where submission.enrollment_id = target_enrollment_id
      and submission.activity_id = target_activity_id
    union all
    -- Praksis som ligger hos mentoren, er levert.
    select max(link.created_at)
    from public.practice_supervisor_links as link
    where link.enrollment_id = target_enrollment_id
      and link.activity_id = target_activity_id
      and link.submits_practice
      and link.revoked_at is null
    having private.practice_signoff_pending(
      target_enrollment_id, target_activity_id)
    union all
    -- Eksamener administrator registrerer selv (DAT).
    select result.recorded_at
    from public.exam_results as result
    where result.enrollment_id = target_enrollment_id
      and result.activity_id = target_activity_id
      and not result.passed
    order by 1
  loop
    while next_attempt < 3 and deadlines[next_attempt] < delivered_at loop
      next_attempt := next_attempt + 1;
    end loop;
    last_attempt := least(next_attempt, 3);
    next_attempt := next_attempt + 1;
  end loop;

  if pending then
    next_attempt := greatest(last_attempt, 1);
  else
    while next_attempt <= 3 and deadlines[next_attempt] < at_time loop
      next_attempt := next_attempt + 1;
    end loop;
  end if;

  exhausted := next_attempt > 3 and not exists (
    select 1 from public.activity_completions as completion
    where completion.enrollment_id = target_enrollment_id
      and completion.activity_id = target_activity_id
      and private.activity_completion_is_active(completion.id)
  );
  attempt := least(next_attempt, 3);
  deadline := deadlines[attempt];
  return next;
end;
$$;

-- Lagrer mentoren. Ny person eller adresse: lenken til den forrige slutter å
-- virke. E-posten kan mangle når påmeldingslista bare har navnet.
create function private.store_practice_mentor(
  target_enrollment_id uuid,
  target_full_name text,
  target_email text,
  target_club_name text default null,
  target_added_by_student boolean default false
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  clean_name text := regexp_replace(btrim(coalesce(target_full_name, '')), '\s+', ' ', 'g');
  clean_email text := nullif(lower(btrim(coalesce(target_email, ''))), '');
  clean_club text := nullif(btrim(coalesce(target_club_name, '')), '');
  existing public.practice_supervisors%rowtype;
begin
  if char_length(clean_name) not between 2 and 120 then
    raise exception using errcode = '22023', message = 'PRACTICE_SUPERVISOR_NAME_INVALID';
  end if;
  if clean_email is not null and (
    clean_email !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]{2,}$'
    or char_length(clean_email) > 254
  ) then
    raise exception using errcode = '22023', message = 'PRACTICE_SUPERVISOR_EMAIL_INVALID';
  end if;
  if exists (
    select 1
    from public.enrollments as enrollment
    join public.profiles as profile on profile.id = enrollment.profile_id
    where enrollment.id = target_enrollment_id
      and profile.normalized_email = clean_email
  ) then
    raise exception using errcode = '22023', message = 'PRACTICE_SUPERVISOR_IS_STUDENT';
  end if;

  select supervisor.* into existing
  from public.practice_supervisors as supervisor
  where supervisor.enrollment_id = target_enrollment_id
  for update;

  if existing.full_name = clean_name then
    clean_email := coalesce(clean_email, existing.email);
  end if;
  if existing.full_name = clean_name
    and existing.email is not distinct from clean_email
    and (clean_club is null or existing.club_name is not distinct from clean_club)
  then
    return false;
  end if;

  insert into public.practice_supervisors (
    enrollment_id, full_name, club_name, email, added_by_student, updated_at
  )
  values (target_enrollment_id, clean_name, left(clean_club, 120), clean_email,
    target_added_by_student, now())
  on conflict (enrollment_id) do update
  set
    full_name = excluded.full_name,
    club_name = coalesce(excluded.club_name, public.practice_supervisors.club_name),
    email = excluded.email,
    added_by_student = excluded.added_by_student,
    -- Rollen klubben oppga gjelder ikke nødvendigvis en ny person.
    role_title = case
      when public.practice_supervisors.full_name = excluded.full_name
        then public.practice_supervisors.role_title
      else null
    end,
    updated_at = now();

  update public.practice_supervisor_links
  set revoked_at = now()
  where enrollment_id = target_enrollment_id
    and revoked_at is null
    and (supervisor_email is distinct from clean_email
      or supervisor_name <> clean_name);
  return true;
end;
$$;

revoke all on function private.store_practice_mentor(uuid, text, text, text, boolean)
  from public, anon, authenticated;

create or replace function public.set_practice_supervisor(
  target_enrollment_id uuid,
  target_activity_id uuid,
  target_full_name text,
  target_email text,
  target_club_name text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor_profile_id uuid;
  is_owner boolean;
  existing public.practice_supervisors%rowtype;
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
  perform private.store_practice_mentor(
    target_enrollment_id, target_full_name, target_email, target_club_name, is_owner);

  -- Ingen navn eller e-post i revisjonssporet: det er tredjeparts-PII.
  insert into public.audit_events (actor_profile_id, action, entity_type, entity_id)
  values (actor_profile_id, 'practice.supervisor_set', 'enrollment', target_enrollment_id::text);
end;
$$;

-- Lenken lages i to steg. Deltakeren ber om godkjenning med sin egen sesjon og
-- får en lenke ingen kjenner koden til. Serveren setter koden etterpå, med
-- tjenestenøkkelen, og sender den bare til mentoren.
revoke all on function public.create_practice_supervisor_link(uuid, uuid, text, timestamptz)
  from public, anon, authenticated;
drop function public.request_practice_signoff(uuid, uuid, text, timestamptz);

create function public.request_practice_signoff(
  target_enrollment_id uuid,
  target_activity_id uuid,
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
  perform private.require_student_practice_access(target_enrollment_id, target_activity_id);

  -- Ligger praksisen alt hos mentoren, er dette en ny e-post på samme
  -- innsending: tidspunktet den ble sendt, står fast, og lenken hen alt har,
  -- virker til den nye er sendt.
  if private.practice_signoff_pending(target_enrollment_id, target_activity_id) then
    update public.practice_supervisor_links as link
    set expires_at = least(greatest(target_expires_at, link.expires_at),
        now() + interval '60 days')
    where link.id = (
      select open_link.id
      from public.practice_supervisor_links as open_link
      where open_link.enrollment_id = target_enrollment_id
        and open_link.activity_id = target_activity_id
        and open_link.submits_practice
        and open_link.revoked_at is null
      order by open_link.created_at desc
      limit 1
    )
    returning jsonb_build_object(
      'linkId', link.id,
      'supervisorName', link.supervisor_name,
      'supervisorEmail', link.supervisor_email,
      'studentName', (
        select profile.display_name
        from public.enrollments as enrollment
        join public.profiles as profile on profile.id = enrollment.profile_id
        where enrollment.id = target_enrollment_id
      ),
      'expiresAt', link.expires_at,
      'resent', true
    ) into link_result;
    return link_result;
  end if;
  blocker := private.practice_submission_blocker(target_enrollment_id, target_activity_id);
  if blocker is not null then
    raise exception using
      errcode = case when blocker = 'PRACTICE_SUBMISSION_STATE_INVALID'
        then '55000' else '22023' end,
      message = blocker;
  end if;
  if exists (
    select 1
    from private.attempt_state(target_enrollment_id, target_activity_id) as state
    where state.exhausted
  ) then
    raise exception using errcode = '55000', message = 'ATTEMPTS_EXHAUSTED';
  end if;

  link_result := public.create_practice_supervisor_link(
    target_enrollment_id, target_activity_id,
    encode(extensions.gen_random_bytes(32), 'hex'), target_expires_at
  );
  update public.practice_supervisor_links
  set submits_practice = true
  where id = (link_result ->> 'linkId')::uuid;

  return link_result || jsonb_build_object('resent', false);
end;
$$;
revoke all on function public.request_practice_signoff(uuid, uuid, timestamptz)
  from public, anon;
grant execute on function public.request_practice_signoff(uuid, uuid, timestamptz)
  to authenticated;

create function public.set_practice_link_token(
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
  set token_hash = target_token_hash
  where id = target_link_id and revoked_at is null;
  if not found then
    raise exception using errcode = '22023', message = 'PRACTICE_SUPERVISOR_LINK_INVALID';
  end if;
end;
$$;
revoke all on function public.set_practice_link_token(uuid, text)
  from public, anon, authenticated;
grant execute on function public.set_practice_link_token(uuid, text) to service_role;


CREATE OR REPLACE FUNCTION public.get_practice_supervisor_view(target_token_hash text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $$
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
            'requirementTitle', requirement.title,
            'plan', reflection.plan,
            'evaluation', reflection.evaluation
          )
          order by entry.occurred_on desc, entry.created_at desc
        )
        from public.practice_entries as entry
        left join public.practice_requirements as requirement
          on requirement.id = entry.requirement_id
        left join public.practice_session_reflections as reflection
          on reflection.entry_id = entry.id
        where entry.enrollment_id = link_record.enrollment_id
          and entry.activity_id = link_record.activity_id
      ), '[]'::jsonb),
      -- Svaret på akkurat denne lenken. Et tidligere nei hører til en annen.
      'answer', (
        select confirmation.decision
        from public.practice_supervisor_confirmations as confirmation
        where confirmation.link_id = link_record.id
        order by confirmation.confirmed_at desc
        limit 1
      ),
      'previousComment', (
        select confirmation.comment
        from public.practice_supervisor_confirmations as confirmation
        where confirmation.enrollment_id = link_record.enrollment_id
          and confirmation.activity_id = link_record.activity_id
          and confirmation.link_id <> link_record.id
          and confirmation.decision = 'declined'
        order by confirmation.confirmed_at desc
        limit 1
      ),
      'requirements', coalesce((
        select jsonb_agg(
          jsonb_build_object('title', requirement.title, 'note', done.note)
          order by requirement.kind, requirement.sort_order)
        from public.practice_requirements as requirement
        cross join lateral (
          select event.note
          from public.practice_requirement_events as event
          where event.enrollment_id = link_record.enrollment_id
            and event.requirement_id = requirement.id
            and event.status = 'submitted'
          order by event.occurred_at desc, event.id desc
          limit 1
        ) as done
        where requirement.activity_id = link_record.activity_id
          and done.note is not null
      ), '[]'::jsonb)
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

drop function public.confirm_practice_as_supervisor(text, text, boolean, boolean, uuid, text);

-- Mentorens svar. Kalles av den åpne mentorsiden med tjenestenøkkelen, og
-- lenkens kode er eneste nøkkel. Ett svar per lenke.
create function public.answer_practice_as_mentor(
  target_token_hash text,
  target_mentor_name text,
  target_approved boolean,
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
  clean_name text := regexp_replace(btrim(coalesce(target_mentor_name, '')), '\s+', ' ', 'g');
  clean_comment text := nullif(btrim(coalesce(target_comment, '')), '');
  new_submission_id uuid;
  totals record;
  next_status public.practice_submission_status;
begin
  select link.* into link_record
  from public.practice_supervisor_links as link
  where link.token_hash = target_token_hash
  for update;
  select state.state into link_state
  from private.practice_supervisor_link_state(target_token_hash) as state;

  if link_record.id is null or link_state is distinct from 'valid'
    or not link_record.submits_practice
  then
    raise exception using errcode = '42501', message = 'PRACTICE_SUPERVISOR_LINK_INVALID';
  end if;
  if exists (
    select 1 from public.practice_supervisor_confirmations as confirmation
    where confirmation.link_id = link_record.id
  ) then
    raise exception using errcode = '55000', message = 'PRACTICE_SUPERVISOR_ANSWERED';
  end if;
  if char_length(clean_name) not between 2 and 120 then
    raise exception using errcode = '22023', message = 'PRACTICE_SUPERVISOR_NAME_INVALID';
  end if;
  if target_approved is null then
    raise exception using errcode = '22023', message = 'PRACTICE_SUPERVISOR_NOTHING_CONFIRMED';
  end if;
  if not target_approved and char_length(coalesce(clean_comment, '')) < 2 then
    raise exception using errcode = '22023', message = 'PRACTICE_REVIEW_COMMENT_REQUIRED';
  end if;
  if char_length(clean_comment) > 2000 then
    raise exception using errcode = '22023', message = 'PRACTICE_SUPERVISOR_COMMENT_TOO_LONG';
  end if;

  select count(*)::integer as entry_count, coalesce(sum(entry.minutes), 0)::integer as minutes
  into totals
  from public.practice_entries as entry
  where entry.enrollment_id = link_record.enrollment_id
    and entry.activity_id = link_record.activity_id;

  new_submission_id := (private.create_practice_submission(
    link_record.enrollment_id, link_record.activity_id, link_record.created_at
  ) ->> 'submissionId')::uuid;

  insert into public.practice_supervisor_confirmations (
    link_id, enrollment_id, activity_id, supervisor_name, decision,
    log_confirmed, session_observed, comment, confirmed_entry_count,
    confirmed_minutes
  )
  values (
    link_record.id, link_record.enrollment_id, link_record.activity_id,
    clean_name, case when target_approved then 'approved' else 'declined' end,
    target_approved, false, clean_comment, totals.entry_count, totals.minutes
  );

  next_status := case when target_approved
    then 'approved_manual' else 'revision_required' end;
  update public.practice_submissions
  set status = next_status, updated_at = now()
  where id = new_submission_id;
  insert into public.practice_submission_events (
    submission_id, event_type, from_status, to_status, reason, actor_profile_id
  )
  values (
    new_submission_id, next_status::text::public.practice_event_type,
    'submitted', next_status,
    clean_comment, null
  );
  if target_approved then
    -- Mentoren har ingen profil. Den som ba om godkjenningen, står på raden.
    perform private.set_practice_completion(
      new_submission_id, true, link_record.created_by, 'assessment', null);
  end if;

  insert into public.audit_events (
    actor_profile_id, action, entity_type, entity_id, after_data
  )
  values (
    null, 'practice.mentor_answered', 'practice_submission',
    new_submission_id::text,
    jsonb_build_object('linkId', link_record.id, 'status', next_status)
  );

  return jsonb_build_object('status', next_status);
end;
$$;
revoke all on function public.answer_practice_as_mentor(text, text, boolean, text)
  from public, anon, authenticated;
grant execute on function public.answer_practice_as_mentor(text, text, boolean, text)
  to service_role;

-- Direkte innsending fra deltakeren finnes ikke lenger: alt går via mentoren.
revoke all on function public.submit_practice(uuid, uuid)
  from public, anon, authenticated;

-- Administrator kan godkjenne og underkjenne alt (Sivert 29.12.2026): når
-- mentoren ikke svarer, når hen har svart nei, og når en godkjent praksis må
-- settes tilbake til ikke ferdig. Loggen må være ført ferdig for å godkjennes.
create function public.decide_practice_as_administrator(
  target_enrollment_id uuid,
  target_activity_id uuid,
  target_approved boolean,
  target_comment text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  latest public.practice_submissions%rowtype;
  sent_at timestamptz;
  clean_comment text := nullif(btrim(coalesce(target_comment, '')), '');
begin
  if not private.is_administrator() then
    raise exception using errcode = '42501', message = 'PRACTICE_REVIEW_FORBIDDEN';
  end if;
  perform private.require_practice_owner_or_staff(target_enrollment_id, target_activity_id);
  if target_approved is null then
    raise exception using errcode = '22023', message = 'PRACTICE_REVIEW_STATE_INVALID';
  end if;
  if not target_approved and char_length(coalesce(clean_comment, '')) < 2 then
    raise exception using errcode = '22023', message = 'PRACTICE_REVIEW_COMMENT_REQUIRED';
  end if;

  select submission.* into latest
  from public.practice_submissions as submission
  where submission.enrollment_id = target_enrollment_id
    and submission.activity_id = target_activity_id
  order by submission.version_number desc
  limit 1;

  if latest.status in ('approved_manual', 'approved_auto') then
    if target_approved then
      raise exception using errcode = '55000', message = 'PRACTICE_REVIEW_STATE_INVALID';
    end if;
    return public.review_practice_submission(latest.id, 'spot_check_revoke', clean_comment);
  end if;

  if latest.status is distinct from 'submitted' then
    if private.practice_signoff_pending(target_enrollment_id, target_activity_id) then
      select max(link.created_at) into sent_at
      from public.practice_supervisor_links as link
      where link.enrollment_id = target_enrollment_id
        and link.activity_id = target_activity_id
        and link.submits_practice
        and link.revoked_at is null;
    elsif not target_approved then
      raise exception using errcode = '55000', message = 'PRACTICE_REVIEW_STATE_INVALID';
    end if;
    latest.id := (private.create_practice_submission(
      target_enrollment_id, target_activity_id, coalesce(sent_at, now())
    ) ->> 'submissionId')::uuid;
  end if;

  -- Avgjørelsen er tatt: mentoren kan ikke svare på en gammel lenke etterpå.
  update public.practice_supervisor_links
  set revoked_at = now()
  where enrollment_id = target_enrollment_id
    and activity_id = target_activity_id
    and revoked_at is null
    and not exists (
      select 1 from public.practice_supervisor_confirmations as confirmation
      where confirmation.link_id = practice_supervisor_links.id
    );

  return public.review_practice_submission(
    latest.id,
    case when target_approved then 'approve' else 'request_revision' end,
    coalesce(clean_comment, 'Godkjent av administrator.')
  );
end;
$$;
revoke all on function public.decide_practice_as_administrator(uuid, uuid, boolean, text)
  from public, anon;
grant execute on function public.decide_practice_as_administrator(uuid, uuid, boolean, text)
  to authenticated;

-- Status på praksisen, samlet: ligger den hos mentoren, og hva ble svaret?
create function private.practice_mentor_status(
  target_enrollment_id uuid,
  target_activity_id uuid
)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'activeLink', (
      select jsonb_build_object(
        'supervisorName', link.supervisor_name,
        'supervisorEmail', link.supervisor_email,
        'createdAt', link.created_at,
        'expiresAt', link.expires_at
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
    'mentor', (
      select jsonb_build_object(
        'fullName', supervisor.full_name,
        'email', supervisor.email,
        'clubName', supervisor.club_name,
        'addedByStudent', supervisor.added_by_student
      )
      from public.practice_supervisors as supervisor
      where supervisor.enrollment_id = target_enrollment_id
    ),
    'decision', (
      select jsonb_build_object(
        'approved', event.to_status in ('approved_manual', 'approved_auto'),
        'byMentor', event.actor_profile_id is null
          and event.event_type in ('approved_manual', 'revision_required'),
        'name', case when event.actor_profile_id is null
          then (
            select confirmation.supervisor_name
            from public.practice_supervisor_confirmations as confirmation
            where confirmation.enrollment_id = target_enrollment_id
              and confirmation.activity_id = target_activity_id
              and confirmation.decision is not null
            order by confirmation.confirmed_at desc
            limit 1
          )
          else (
            select profile.display_name
            from public.profiles as profile
            where profile.id = event.actor_profile_id
          )
        end,
        'comment', nullif(event.reason, 'Godkjent av administrator.'),
        'decidedAt', event.occurred_at
      )
      from public.practice_submission_events as event
      join public.practice_submissions as submission
        on submission.id = event.submission_id
      where submission.enrollment_id = target_enrollment_id
        and submission.activity_id = target_activity_id
        and event.event_type <> 'submitted'
      order by submission.version_number desc, event.occurred_at desc, event.id desc
      limit 1
    )
  )
$$;
revoke all on function private.practice_mentor_status(uuid, uuid)
  from public, anon, authenticated;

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
  return private.practice_mentor_status(target_enrollment_id, target_activity_id);
end;
$$;

-- Hele kurset på én gang, for kurslærer og administrator.
create function public.get_course_practice_status(target_course_run_id uuid)
returns table (enrollment_id uuid, activity_id uuid, status jsonb)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not (
    private.is_administrator()
    or private.has_course_role(
      target_course_run_id,
      array['course_teacher', 'course_lead']::public.portal_role[]
    )
  ) then
    raise exception using errcode = '42501', message = 'PRACTICE_SUPERVISOR_FORBIDDEN';
  end if;

  return query
  select enrollment.id, definition.activity_id,
    private.practice_mentor_status(enrollment.id, definition.activity_id)
  from public.enrollments as enrollment
  join public.learning_paths as learning_path
    on learning_path.course_run_id = enrollment.course_run_id
  join public.activities as activity
    on activity.learning_path_id = learning_path.id
  join public.practice_definitions as definition
    on definition.activity_id = activity.id
  where enrollment.course_run_id = target_course_run_id
    and enrollment.status in ('active', 'completed');
end;
$$;
revoke all on function public.get_course_practice_status(uuid) from public, anon;
grant execute on function public.get_course_practice_status(uuid) to authenticated;

-- Administrator kan godkjenne praksis også etter at forsøkene er brukt opp.
CREATE OR REPLACE FUNCTION private.require_attempt_left()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $$
declare
  owner_enrollment_id uuid;
  owner_activity_id uuid;
begin
  if tg_table_name = 'practice_submissions' then
    owner_enrollment_id := new.enrollment_id;
    owner_activity_id := new.activity_id;
  else
    select submission.enrollment_id, submission.activity_id
    into owner_enrollment_id, owner_activity_id
    from public.assignment_submissions as submission
    where submission.id = new.submission_id;
  end if;

  if tg_table_name = 'practice_submissions' and private.is_administrator() then
    return new;
  end if;

  if exists (
    select 1
    from private.attempt_state(
      owner_enrollment_id, owner_activity_id, new.submitted_at) as state
    where state.exhausted
  ) then
    raise exception using errcode = '55000', message = 'ATTEMPTS_EXHAUSTED';
  end if;
  return new;
end;
$$;

-- Mentoren følger med påmeldingslista.
CREATE OR REPLACE FUNCTION public.commit_checkin_import(target_course_run_id uuid, rows jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $$
declare
  actor_profile_id uuid;
  entry jsonb;
  existing_profile public.profiles%rowtype;
  matched_profile uuid;
  created integer := 0;
  updated integer := 0;
  enrolled integer := 0;
  skipped integer := 0;
  mentors integer := 0;
  target_enrollment uuid;
begin
  actor_profile_id := private.current_profile_id();

  if actor_profile_id is null or not private.is_administrator() then
    raise exception using errcode = '42501', message = 'IMPORT_FORBIDDEN';
  end if;

  if not exists (
    select 1 from public.course_runs where id = target_course_run_id
  ) then
    raise exception using
      errcode = '22023', message = 'IMPORT_COURSE_NOT_FOUND';
  end if;

  if jsonb_typeof(rows) <> 'array' then
    raise exception using errcode = '22023', message = 'IMPORT_ROWS_INVALID';
  end if;

  if jsonb_array_length(rows) > 5000 then
    raise exception using errcode = '22023', message = 'IMPORT_TOO_MANY_ROWS';
  end if;

  for entry in select * from jsonb_array_elements(rows)
  loop
    -- Bare rader forhåndsvisningen merket som handling slipper gjennom.
    -- «uendret», «mulig duplikat» og «avvist» skal aldri skrives.
    if coalesce(entry ->> 'status', '') not in ('ny', 'oppdater') then
      skipped := skipped + 1;
      continue;
    end if;

    if coalesce(btrim(entry ->> 'email'), '') = ''
      or coalesce(btrim(entry ->> 'displayName'), '') = '' then
      skipped := skipped + 1;
      continue;
    end if;

    select * into existing_profile
    from public.profiles
    where normalized_email = lower(btrim(entry ->> 'email'));

    if found then
      matched_profile := existing_profile.id;

      update public.profiles
      set
        display_name = btrim(entry ->> 'displayName'),
        club_name = nullif(btrim(coalesce(entry ->> 'clubName', '')), ''),
        birth_year = coalesce(
          (entry ->> 'birthYear')::int, existing_profile.birth_year
        ),
        gender = coalesce(
          nullif(btrim(coalesce(entry ->> 'gender', '')), ''),
          existing_profile.gender
        ),
        updated_at = now()
      where id = matched_profile
        and (
          display_name is distinct from btrim(entry ->> 'displayName')
          or club_name is distinct from
             nullif(btrim(coalesce(entry ->> 'clubName', '')), '')
          or birth_year is distinct from coalesce(
               (entry ->> 'birthYear')::int, existing_profile.birth_year
             )
          or gender is distinct from coalesce(
               nullif(btrim(coalesce(entry ->> 'gender', '')), ''),
               existing_profile.gender
             )
        );

      if found then
        updated := updated + 1;
      end if;
    else
      insert into public.profiles
        (display_name, normalized_email, club_name, birth_year, gender)
      values (
        btrim(entry ->> 'displayName'),
        lower(btrim(entry ->> 'email')),
        nullif(btrim(coalesce(entry ->> 'clubName', '')), ''),
        (entry ->> 'birthYear')::int,
        nullif(btrim(coalesce(entry ->> 'gender', '')), '')
      )
      returning id into matched_profile;

      created := created + 1;
    end if;

    -- Påmeldingen er det som gjør deltakeren synlig på kurset.
    if not exists (
      select 1 from public.enrollments as existing_enrollment
      where existing_enrollment.course_run_id = target_course_run_id
        and existing_enrollment.profile_id = matched_profile
    ) then
      insert into public.enrollments
        (course_run_id, profile_id, status, status_changed_at)
      values (target_course_run_id, matched_profile, 'active', now());

      enrolled := enrolled + 1;
    end if;

    if nullif(btrim(coalesce(entry ->> 'mentorName', '')), '') is not null then
      select existing_enrollment.id into target_enrollment
      from public.enrollments as existing_enrollment
      where existing_enrollment.course_run_id = target_course_run_id
        and existing_enrollment.profile_id = matched_profile;
      if private.store_practice_mentor(
        target_enrollment, entry ->> 'mentorName', entry ->> 'mentorEmail')
      then
        mentors := mentors + 1;
      end if;
    end if;
  end loop;

  insert into public.audit_events (
    actor_profile_id, action, entity_type, entity_id, after_data
  )
  values (
    actor_profile_id,
    'import.committed',
    'course_run',
    target_course_run_id::text,
    jsonb_build_object(
      'created', created,
      'updated', updated,
      'enrolled', enrolled,
      'skipped', skipped,
      'mentors', mentors
    )
  );

  return jsonb_build_object(
    'created', created,
    'updated', updated,
    'enrolled', enrolled,
    'skipped', skipped,
    'mentors', mentors
  );
end;
$$;
