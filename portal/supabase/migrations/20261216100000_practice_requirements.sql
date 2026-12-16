-- Praksis i klubb med arbeidskrav (Trener 1 og Trener 2).
--
-- Bestilt av Sivert 2026-12-16. Modellen:
--   * Alt deltakeren fører har timer, og alle timer teller mot totalen
--     (practice_definitions.required_minutes: 45 t for T1, 75 t for T2).
--   * Hver økt føres med dato, målgruppe, varighet, tema og «Hører til»: et
--     arbeidskrav eller annen praksis (requirement_id null).
--   * Arbeidskravene er obligatoriske eller valgfrie. Deltakeren velger selv
--     de valgfrie, minst electives_required av dem, og kan bytte så lenge
--     kravet ikke er sendt inn eller godkjent.
--   * Bare ett krav har et timeminimum (praksiskravet, min_minutes). Inntil
--     max_planning_percent av minimumet kan være planlegging og evaluering.
--   * Hvert krav sendes til godkjenning for seg og godkjennes av kurslærer
--     eller administrator. Godkjent krav gir hake i læringsløpet.
--   * Hele praksisen sendes inn (submit_practice) når alle obligatoriske og
--     nok valgfrie krav er godkjent og totalen er nådd. Godkjent innsending gir
--     haken på praksisaktiviteten, som før.
--
-- Tabellene leses bare gjennom security definer-funksjonene under. Veileder i
-- klubb er tredjeparts-PII (navn og kontakt) og ligger i egen tabell uten
-- direkte lesetilgang.

create type public.practice_requirement_kind as enum ('mandatory', 'elective');

create type public.practice_requirement_status as enum (
  'submitted',
  'approved',
  'revision_required'
);

alter table public.practice_definitions
  add column electives_required smallint not null default 0
    constraint practice_definitions_electives_required_valid
    check (electives_required between 0 and 20),
  add column deadline_on date,
  add column next_review_on date,
  add column target_groups text[] not null default '{}'::text[],
  add constraint practice_definitions_review_after_deadline
    check (next_review_on is null or deadline_on is null or next_review_on > deadline_on);

create table public.practice_requirements (
  id uuid primary key default gen_random_uuid(),
  activity_id uuid not null
    references public.practice_definitions(activity_id) on delete cascade,
  kind public.practice_requirement_kind not null,
  title text not null
    constraint practice_requirements_title_length
    check (char_length(btrim(title)) between 2 and 120),
  description text not null
    constraint practice_requirements_description_not_blank
    check (char_length(btrim(description)) > 0),
  min_minutes integer
    constraint practice_requirements_min_minutes_positive
    check (min_minutes is null or min_minutes > 0),
  max_planning_percent smallint not null default 20
    constraint practice_requirements_planning_percent_valid
    check (max_planning_percent between 0 and 100),
  sort_order integer not null default 0,
  constraint practice_requirements_title_unique unique (activity_id, title)
);

create index practice_requirements_activity_idx
  on public.practice_requirements (activity_id, sort_order);

alter table public.practice_entries
  add column requirement_id uuid
    references public.practice_requirements(id) on delete restrict,
  add column target_group text
    constraint practice_entries_target_group_length
    check (target_group is null or char_length(btrim(target_group)) between 2 and 80);

create index practice_entries_requirement_idx
  on public.practice_entries (enrollment_id, requirement_id);

create table public.practice_elective_choices (
  enrollment_id uuid not null references public.enrollments(id) on delete cascade,
  requirement_id uuid not null
    references public.practice_requirements(id) on delete cascade,
  chosen_by uuid not null references public.profiles(id) on delete restrict,
  chosen_at timestamptz not null default now(),
  primary key (enrollment_id, requirement_id)
);

create table public.practice_requirement_events (
  id bigint generated always as identity primary key,
  enrollment_id uuid not null references public.enrollments(id) on delete restrict,
  requirement_id uuid not null
    references public.practice_requirements(id) on delete restrict,
  status public.practice_requirement_status not null,
  note text
    constraint practice_requirement_events_note_length
    check (note is null or char_length(note) <= 4000),
  actor_profile_id uuid not null references public.profiles(id) on delete restrict,
  occurred_at timestamptz not null default now()
);

create index practice_requirement_events_lookup_idx
  on public.practice_requirement_events (enrollment_id, requirement_id, occurred_at desc, id desc);

create trigger practice_requirement_events_reject_mutation
before update or delete on public.practice_requirement_events
for each row execute function private.reject_practice_event_mutation();

-- Veileder/kontaktperson i klubben. Klubben oppgir veilederen ved påmelding.
create table public.practice_supervisors (
  enrollment_id uuid primary key references public.enrollments(id) on delete cascade,
  full_name text not null
    constraint practice_supervisors_name_length
    check (char_length(btrim(full_name)) between 2 and 120),
  role_title text
    constraint practice_supervisors_role_length
    check (role_title is null or char_length(role_title) <= 120),
  club_name text
    constraint practice_supervisors_club_length
    check (club_name is null or char_length(club_name) <= 120),
  email text
    constraint practice_supervisors_email_format
    check (email is null or (email ~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]{2,}$'
           and char_length(email) <= 254)),
  updated_at timestamptz not null default now()
);

alter table public.practice_requirements enable row level security;
alter table public.practice_elective_choices enable row level security;
alter table public.practice_requirement_events enable row level security;
alter table public.practice_supervisors enable row level security;
alter table public.practice_supervisors force row level security;

revoke all on table public.practice_requirements from anon, authenticated;
revoke all on table public.practice_elective_choices from anon, authenticated;
revoke all on table public.practice_requirement_events from anon, authenticated;
revoke all on table public.practice_supervisors from anon, authenticated;
revoke all on sequence public.practice_requirement_events_id_seq from anon, authenticated;

-- Siste vedtak per krav for én påmelding.
create function private.practice_requirement_latest(
  target_enrollment_id uuid,
  target_requirement_id uuid
)
returns public.practice_requirement_events
language sql
stable
security definer
set search_path = ''
as $$
  select event.*
  from public.practice_requirement_events as event
  where event.enrollment_id = target_enrollment_id
    and event.requirement_id = target_requirement_id
  order by event.occurred_at desc, event.id desc
  limit 1
$$;

-- Hele praksisplanen for én påmelding, slik både deltaker og kurslærer ser den.
create function private.practice_plan(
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
          'createdAt', entry.created_at
        )
        order by entry.occurred_on desc, entry.created_at desc
      )
      from public.practice_entries as entry
      where entry.enrollment_id = target_enrollment_id
        and entry.activity_id = target_activity_id
    ), '[]'::jsonb)
  );
end;
$$;

-- Deltakerens egen plan for et praksiskrav i løpet hun er påmeldt.
create function public.get_practice_plan(target_activity_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  enrollment_id uuid;
begin
  select enrollment.id into enrollment_id
  from public.enrollments as enrollment
  join public.learning_paths as learning_path
    on learning_path.course_run_id = enrollment.course_run_id
    and learning_path.status = 'published'
  join public.activities as activity
    on activity.learning_path_id = learning_path.id
    and activity.id = target_activity_id
    and activity.activity_type = 'practice'
  where enrollment.profile_id = private.current_profile_id()
    and enrollment.status in ('active', 'completed')
  limit 1;

  if enrollment_id is null then
    raise exception using errcode = '42501', message = 'PRACTICE_ACCESS_FORBIDDEN';
  end if;

  return private.practice_plan(enrollment_id, target_activity_id);
end;
$$;

create function private.require_practice_staff(target_enrollment_id uuid)
returns uuid
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  actor_profile_id uuid := private.current_profile_id();
  run_id uuid;
begin
  select enrollment.course_run_id into run_id
  from public.enrollments as enrollment
  where enrollment.id = target_enrollment_id;

  if actor_profile_id is null or run_id is null or not (
    private.is_administrator()
    or private.has_course_role(
      run_id,
      array['course_teacher', 'course_lead']::public.portal_role[]
    )
  ) then
    raise exception using errcode = '42501', message = 'PRACTICE_REVIEW_FORBIDDEN';
  end if;

  return actor_profile_id;
end;
$$;

-- Kurslærerens innsyn i én deltakers praksisplan.
create function public.get_practice_plan_for_staff(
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
  perform private.require_practice_staff(target_enrollment_id);
  return private.practice_plan(target_enrollment_id, target_activity_id);
end;
$$;

-- Krav som venter på kurslærer, for kursene kurslæreren har.
create function public.list_practice_requirement_queue()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(jsonb_agg(row_data order by (row_data ->> 'submittedAt')), '[]'::jsonb)
  from (
    select jsonb_build_object(
      'enrollmentId', enrollment.id,
      'activityId', requirement.activity_id,
      'requirementId', requirement.id,
      'requirementTitle', requirement.title,
      'studentName', profile.display_name,
      'courseTitle', course_run.title,
      'submittedAt', latest.occurred_at
    ) as row_data
    from public.practice_requirements as requirement
    join public.activities as activity on activity.id = requirement.activity_id
    join public.learning_paths as learning_path on learning_path.id = activity.learning_path_id
    join public.enrollments as enrollment on enrollment.course_run_id = learning_path.course_run_id
    join public.profiles as profile on profile.id = enrollment.profile_id
    join public.course_runs as course_run on course_run.id = enrollment.course_run_id
    join lateral private.practice_requirement_latest(enrollment.id, requirement.id) as latest on true
    where latest.status = 'submitted'
      and (
        private.is_administrator()
        or private.has_course_role(
          enrollment.course_run_id,
          array['course_teacher', 'course_lead']::public.portal_role[]
        )
      )
  ) as rows
$$;

create function private.require_practice_requirement(
  target_activity_id uuid,
  target_requirement_id uuid
)
returns public.practice_requirements
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  requirement_record public.practice_requirements%rowtype;
begin
  select requirement.* into requirement_record
  from public.practice_requirements as requirement
  where requirement.id = target_requirement_id
    and requirement.activity_id = target_activity_id;

  if requirement_record.id is null then
    raise exception using errcode = '22023', message = 'PRACTICE_REQUIREMENT_INVALID';
  end if;

  return requirement_record;
end;
$$;

create function private.require_practice_log_open(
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
  ) then
    raise exception using errcode = '55000', message = 'PRACTICE_LOG_LOCKED';
  end if;
end;
$$;

-- Én økt: dato, målgruppe, varighet, tema og hvilket krav den hører til.
create function public.log_practice_session(
  target_enrollment_id uuid,
  target_activity_id uuid,
  target_occurred_on date,
  target_minutes integer,
  target_category text,
  target_theme text,
  target_group text,
  target_requirement_id uuid,
  target_idempotency_key uuid
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  access_record jsonb;
  requirement_record public.practice_requirements%rowtype;
  latest_record public.practice_requirement_events%rowtype;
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

    latest_record := private.practice_requirement_latest(
      target_enrollment_id,
      target_requirement_id
    );

    if latest_record.status in ('submitted', 'approved') then
      raise exception using errcode = '55000', message = 'PRACTICE_REQUIREMENT_LOCKED';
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

-- Velg eller fjern et valgfritt krav. Kan byttes til kravet er sendt inn.
create function public.choose_practice_elective(
  target_enrollment_id uuid,
  target_activity_id uuid,
  target_requirement_id uuid,
  target_chosen boolean
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  access_record jsonb;
  requirement_record public.practice_requirements%rowtype;
  latest_record public.practice_requirement_events%rowtype;
begin
  access_record := private.require_student_practice_access(
    target_enrollment_id,
    target_activity_id
  );
  perform private.require_practice_log_open(target_enrollment_id, target_activity_id);
  requirement_record := private.require_practice_requirement(
    target_activity_id,
    target_requirement_id
  );

  if requirement_record.kind <> 'elective' then
    raise exception using errcode = '22023', message = 'PRACTICE_REQUIREMENT_NOT_ELECTIVE';
  end if;

  if target_chosen then
    insert into public.practice_elective_choices (enrollment_id, requirement_id, chosen_by)
    values (target_enrollment_id, target_requirement_id, (access_record ->> 'profileId')::uuid)
    on conflict do nothing;
  else
    latest_record := private.practice_requirement_latest(
      target_enrollment_id,
      target_requirement_id
    );
    if latest_record.status in ('submitted', 'approved') then
      raise exception using errcode = '55000', message = 'PRACTICE_REQUIREMENT_LOCKED';
    end if;

    delete from public.practice_elective_choices
    where enrollment_id = target_enrollment_id
      and requirement_id = target_requirement_id;
  end if;

  return jsonb_build_object('requirementId', target_requirement_id, 'chosen', target_chosen);
end;
$$;

-- Deltakeren melder at et krav er gjennomført.
create function public.submit_practice_requirement(
  target_enrollment_id uuid,
  target_activity_id uuid,
  target_requirement_id uuid,
  target_note text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  access_record jsonb;
  requirement_record public.practice_requirements%rowtype;
  latest_record public.practice_requirement_events%rowtype;
  delivery_minutes integer;
  planning_minutes integer;
  entry_count integer;
begin
  access_record := private.require_student_practice_access(
    target_enrollment_id,
    target_activity_id
  );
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

  latest_record := private.practice_requirement_latest(
    target_enrollment_id,
    target_requirement_id
  );
  if latest_record.status in ('submitted', 'approved') then
    raise exception using errcode = '55000', message = 'PRACTICE_REQUIREMENT_LOCKED';
  end if;

  select
    coalesce(sum(entry.minutes) filter (where entry.category = 'delivery'), 0)::integer,
    coalesce(sum(entry.minutes) filter (where entry.category = 'planning'), 0)::integer,
    count(*)::integer
  into delivery_minutes, planning_minutes, entry_count
  from public.practice_entries as entry
  where entry.enrollment_id = target_enrollment_id
    and entry.requirement_id = target_requirement_id;

  if entry_count = 0 then
    raise exception using errcode = '22023', message = 'PRACTICE_REQUIREMENT_EMPTY';
  end if;

  if requirement_record.min_minutes is not null
    and delivery_minutes + least(
      planning_minutes,
      requirement_record.min_minutes * requirement_record.max_planning_percent / 100
    ) < requirement_record.min_minutes
  then
    raise exception using errcode = '22023', message = 'PRACTICE_REQUIREMENT_MINUTES_MISSING';
  end if;

  insert into public.practice_requirement_events (
    enrollment_id, requirement_id, status, note, actor_profile_id
  )
  values (
    target_enrollment_id,
    target_requirement_id,
    'submitted',
    nullif(btrim(coalesce(target_note, '')), ''),
    (access_record ->> 'profileId')::uuid
  );

  return jsonb_build_object('requirementId', target_requirement_id, 'status', 'submitted');
end;
$$;

-- Kurslærer eller administrator godkjenner eller sender tilbake et krav.
create function public.review_practice_requirement(
  target_enrollment_id uuid,
  target_activity_id uuid,
  target_requirement_id uuid,
  target_action text,
  target_comment text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor_profile_id uuid;
  latest_record public.practice_requirement_events%rowtype;
  next_status public.practice_requirement_status;
begin
  actor_profile_id := private.require_practice_staff(target_enrollment_id);
  perform private.require_practice_requirement(target_activity_id, target_requirement_id);

  latest_record := private.practice_requirement_latest(
    target_enrollment_id,
    target_requirement_id
  );
  if latest_record.status is distinct from 'submitted' then
    raise exception using errcode = '55000', message = 'PRACTICE_REQUIREMENT_NOT_SUBMITTED';
  end if;

  if target_action = 'approve' then
    next_status := 'approved';
  elsif target_action = 'request_revision' then
    if char_length(btrim(coalesce(target_comment, ''))) < 2 then
      raise exception using errcode = '22023', message = 'PRACTICE_REVIEW_COMMENT_REQUIRED';
    end if;
    next_status := 'revision_required';
  else
    raise exception using errcode = '22023', message = 'PRACTICE_REVIEW_ACTION_INVALID';
  end if;

  insert into public.practice_requirement_events (
    enrollment_id, requirement_id, status, note, actor_profile_id
  )
  values (
    target_enrollment_id,
    target_requirement_id,
    next_status,
    nullif(btrim(coalesce(target_comment, '')), ''),
    actor_profile_id
  );

  insert into public.audit_events (actor_profile_id, action, entity_type, entity_id, after_data)
  values (
    actor_profile_id,
    'practice.requirement_' || next_status::text,
    'practice_requirement',
    target_requirement_id::text,
    jsonb_build_object('enrollmentId', target_enrollment_id)
  );

  return jsonb_build_object('requirementId', target_requirement_id, 'status', next_status);
end;
$$;

-- Hele praksisen kan bare sendes inn når kravene er godkjent.
create function private.practice_requirements_missing(
  target_enrollment_id uuid,
  target_activity_id uuid
)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select
    (
      select count(*)::integer
      from public.practice_requirements as requirement
      left join lateral private.practice_requirement_latest(
        target_enrollment_id, requirement.id
      ) as latest on true
      where requirement.activity_id = target_activity_id
        and requirement.kind = 'mandatory'
        and latest.status is distinct from 'approved'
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
          and latest.status = 'approved'
      )
    )
$$;

create function private.guard_practice_submission_requirements()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if private.practice_requirements_missing(new.enrollment_id, new.activity_id) > 0 then
    raise exception using errcode = '22023', message = 'PRACTICE_REQUIREMENTS_MISSING';
  end if;
  return new;
end;
$$;

create trigger practice_submissions_require_requirements
before insert on public.practice_submissions
for each row execute function private.guard_practice_submission_requirements();

revoke all on function private.practice_requirement_latest(uuid, uuid) from public, anon, authenticated;
revoke all on function private.practice_plan(uuid, uuid) from public, anon, authenticated;
revoke all on function private.require_practice_staff(uuid) from public, anon, authenticated;
revoke all on function private.require_practice_requirement(uuid, uuid) from public, anon, authenticated;
revoke all on function private.require_practice_log_open(uuid, uuid) from public, anon, authenticated;
revoke all on function private.practice_requirements_missing(uuid, uuid) from public, anon, authenticated;
revoke all on function private.guard_practice_submission_requirements() from public, anon, authenticated;

revoke all on function public.get_practice_plan(uuid) from public, anon;
revoke all on function public.get_practice_plan_for_staff(uuid, uuid) from public, anon;
revoke all on function public.list_practice_requirement_queue() from public, anon;
revoke all on function public.log_practice_session(uuid, uuid, date, integer, text, text, text, uuid, uuid) from public, anon;
revoke all on function public.choose_practice_elective(uuid, uuid, uuid, boolean) from public, anon;
revoke all on function public.submit_practice_requirement(uuid, uuid, uuid, text) from public, anon;
revoke all on function public.review_practice_requirement(uuid, uuid, uuid, text, text) from public, anon;

grant execute on function public.get_practice_plan(uuid) to authenticated;
grant execute on function public.get_practice_plan_for_staff(uuid, uuid) to authenticated;
grant execute on function public.list_practice_requirement_queue() to authenticated;
grant execute on function public.log_practice_session(uuid, uuid, date, integer, text, text, text, uuid, uuid) to authenticated;
grant execute on function public.choose_practice_elective(uuid, uuid, uuid, boolean) to authenticated;
grant execute on function public.submit_practice_requirement(uuid, uuid, uuid, text) to authenticated;
grant execute on function public.review_practice_requirement(uuid, uuid, uuid, text, text) to authenticated;
