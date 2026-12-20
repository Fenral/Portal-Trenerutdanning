-- Planlegging og evaluering på økta.
--
-- Bestilt av Sivert 2026-12-20: «Planlegging skal legges inn på økten (ha et
-- sted hvor man kan legge til planlegging og evaluering).»
--
-- Hver økt deltakeren leder kan få:
--   * en plan (mål og opplegg) og en evaluering (hva gikk bra, hva endres),
--     lagret i practice_session_reflections, én rad per økt, og
--   * tid brukt på planlegging og evaluering av akkurat den økta. Tiden føres
--     som en vanlig planleggingsrad i practice_entries med session_entry_id
--     satt til økta. Da teller den som før (planlegging inntil 20 % av
--     praksiskravet), og ingen summering trenger å endres. Praksisrader er
--     uforanderlige, så tiden kan legges til, ikke endres.
--
-- Teksten kan endres så lenge loggen er åpen og kravet økta hører til ikke er
-- sendt inn eller godkjent. Tabellen har RLS uten policyer og ingen
-- rettigheter for anon eller authenticated: den leses gjennom practice_plan
-- (deltakeren selv og kurslærer/administrator) og skrives bare gjennom
-- save_practice_session_reflection.

alter table public.practice_entries
  add column session_entry_id uuid
    references public.practice_entries(id) on delete restrict;

create index practice_entries_session_entry_idx
  on public.practice_entries (session_entry_id)
  where session_entry_id is not null;

create table public.practice_session_reflections (
  entry_id uuid primary key
    references public.practice_entries(id) on delete cascade,
  plan text
    constraint practice_session_reflections_plan_length
    check (plan is null or char_length(plan) between 1 and 4000),
  evaluation text
    constraint practice_session_reflections_evaluation_length
    check (evaluation is null or char_length(evaluation) between 1 and 4000),
  updated_by uuid not null references public.profiles(id) on delete restrict,
  updated_at timestamptz not null default now()
);

alter table public.practice_session_reflections enable row level security;
alter table public.practice_session_reflections force row level security;
revoke all on table public.practice_session_reflections from public, anon, authenticated;

-- Samme som i 20261216100000_practice_requirements.sql, men hver økt får
-- med plan, evaluering og hvilken økt en planleggingsrad hører til.
create or replace function private.practice_plan(
  target_enrollment_id uuid,
  target_activity_id uuid
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  definition_record public.practice_definitions%rowtype;
  enrollment_record public.enrollments%rowtype;
  activity_title text;
  latest_submission_status public.practice_submission_status;
begin
  select definition.* into definition_record
  from public.practice_definitions as definition
  where definition.activity_id = target_activity_id;

  if definition_record.activity_id is null then
    raise exception using errcode = '22023', message = 'PRACTICE_DEFINITION_MISSING';
  end if;

  select enrollment.* into enrollment_record
  from public.enrollments as enrollment
  where enrollment.id = target_enrollment_id;

  select activity.title into activity_title
  from public.activities as activity
  where activity.id = target_activity_id;

  select submission.status into latest_submission_status
  from public.practice_submissions as submission
  where submission.enrollment_id = target_enrollment_id
    and submission.activity_id = target_activity_id
  order by submission.version_number desc
  limit 1;

  return jsonb_build_object(
    'activityId', target_activity_id,
    'activityTitle', activity_title,
    'enrollmentId', target_enrollment_id,
    'courseRunId', enrollment_record.course_run_id,
    'studentName', (
      select profile.display_name
      from public.profiles as profile
      where profile.id = enrollment_record.profile_id
    ),
    'requiredMinutes', definition_record.required_minutes,
    'electivesRequired', definition_record.electives_required,
    'deadlineOn', definition_record.deadline_on,
    'nextReviewOn', definition_record.next_review_on,
    'targetGroups', to_jsonb(definition_record.target_groups),
    'submissionStatus', latest_submission_status,
    'supervisor', (
      select jsonb_build_object(
        'fullName', supervisor.full_name,
        'roleTitle', supervisor.role_title,
        'clubName', supervisor.club_name,
        'email', supervisor.email
      )
      from public.practice_supervisors as supervisor
      where supervisor.enrollment_id = target_enrollment_id
    ),
    'requirements', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'id', requirement.id,
          'kind', requirement.kind,
          'title', requirement.title,
          'description', requirement.description,
          'minMinutes', requirement.min_minutes,
          'maxPlanningPercent', requirement.max_planning_percent,
          'chosen', requirement.kind = 'mandatory' or exists (
            select 1 from public.practice_elective_choices as choice
            where choice.enrollment_id = target_enrollment_id
              and choice.requirement_id = requirement.id
          ),
          'status', latest.status,
          'statusNote', latest.note,
          'statusAt', latest.occurred_at,
          'submittedNote', (
            select event.note
            from public.practice_requirement_events as event
            where event.enrollment_id = target_enrollment_id
              and event.requirement_id = requirement.id
              and event.status = 'submitted'
            order by event.occurred_at desc, event.id desc
            limit 1
          ),
          'deliveryMinutes', coalesce(sums.delivery_minutes, 0),
          'planningMinutes', coalesce(sums.planning_minutes, 0),
          'entryCount', coalesce(sums.entry_count, 0)
        )
        order by requirement.kind, requirement.sort_order, requirement.title
      )
      from public.practice_requirements as requirement
      left join lateral private.practice_requirement_latest(
        target_enrollment_id, requirement.id
      ) as latest on true
      left join lateral (
        select
          sum(entry.minutes) filter (where entry.category = 'delivery')::integer as delivery_minutes,
          sum(entry.minutes) filter (where entry.category = 'planning')::integer as planning_minutes,
          count(*)::integer as entry_count
        from public.practice_entries as entry
        where entry.enrollment_id = target_enrollment_id
          and entry.activity_id = target_activity_id
          and entry.requirement_id = requirement.id
      ) as sums on true
      where requirement.activity_id = target_activity_id
    ), '[]'::jsonb),
    'entries', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'id', entry.id,
          'occurredOn', entry.occurred_on,
          'minutes', entry.minutes,
          'category', entry.category,
          'theme', entry.description,
          'targetGroup', entry.target_group,
          'requirementId', entry.requirement_id,
          'createdAt', entry.created_at,
          'sessionEntryId', entry.session_entry_id,
          'plan', reflection.plan,
          'evaluation', reflection.evaluation
        )
        order by entry.occurred_on desc, entry.created_at desc
      )
      from public.practice_entries as entry
      left join public.practice_session_reflections as reflection
        on reflection.entry_id = entry.id
      where entry.enrollment_id = target_enrollment_id
        and entry.activity_id = target_activity_id
    ), '[]'::jsonb)
  );
end;
$$;


-- Lagre plan og evaluering for én økt, og legg eventuelt til tid brukt på
-- planlegging og evaluering av den. Tom tekst fjerner feltet.
create function public.save_practice_session_reflection(
  target_entry_id uuid,
  target_plan text,
  target_evaluation text,
  target_planning_minutes integer,
  target_idempotency_key uuid
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  access_record jsonb;
  session_record public.practice_entries%rowtype;
  latest_record public.practice_requirement_events%rowtype;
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

  if session_record.requirement_id is not null then
    latest_record := private.practice_requirement_latest(
      session_record.enrollment_id,
      session_record.requirement_id
    );
    if latest_record.status in ('submitted', 'approved') then
      raise exception using errcode = '55000', message = 'PRACTICE_REQUIREMENT_LOCKED';
    end if;
  end if;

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

revoke all on function private.practice_plan(uuid, uuid) from public, anon, authenticated;
revoke all on function public.save_practice_session_reflection(uuid, text, text, integer, uuid) from public, anon;
grant execute on function public.save_practice_session_reflection(uuid, text, text, integer, uuid) to authenticated;
