-- Tre forsøk på alt med frist (punkt 10).
-- Besluttet av Sivert 27.12.2026: alle oppgaver med frist, også praksis, har
-- tre forsøk. Hvert forsøk har en forhåndsutfylt frist som utdanningsansvarlig
-- kan endre for hele kurset eller for én deltaker. En frist uten levering
-- bruker opp ett forsøk, og etter tre er det stopp.
-- Avløser beslutningen 18.12.2026 om at portalen ikke teller forsøk.

alter table public.assignment_definitions
  add column second_deadline timestamptz,
  add column third_deadline timestamptz;
alter table public.practice_definitions
  add column third_deadline_on date;

-- Fristene som står når ingen har bestemt noe annet: eksamen to og fire
-- måneder etter den første, praksis 1. november etter at kurset er ferdig,
-- deretter 1. februar og 1. mai.
create function private.fill_assignment_attempts()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.second_deadline := coalesce(new.second_deadline,
    ((new.default_deadline at time zone 'Europe/Oslo') + interval '2 months')
      at time zone 'Europe/Oslo');
  new.third_deadline := coalesce(new.third_deadline,
    ((new.default_deadline at time zone 'Europe/Oslo') + interval '4 months')
      at time zone 'Europe/Oslo');
  return new;
end;
$$;

create function private.fill_practice_attempts()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  course_ends_on date;
  deadline_year integer;
begin
  if new.deadline_on is null then
    select run.ends_on into course_ends_on
    from public.activities as activity
    join public.learning_paths as path on path.id = activity.learning_path_id
    join public.course_runs as run on run.id = path.course_run_id
    where activity.id = new.activity_id;
    if course_ends_on is null then return new; end if;
    deadline_year := extract(year from course_ends_on)::integer;
    if course_ends_on > make_date(deadline_year, 11, 1) then
      deadline_year := deadline_year + 1;
    end if;
    new.deadline_on := make_date(deadline_year, 11, 1);
    new.next_review_on := null;
  end if;
  new.next_review_on := coalesce(new.next_review_on,
    (new.deadline_on + interval '3 months')::date);
  new.third_deadline_on := coalesce(new.third_deadline_on,
    (new.next_review_on + interval '3 months')::date);
  return new;
end;
$$;

-- Også ved oppdatering, så radene som finnes fra før, fylles ut under.
create trigger assignment_definitions_fill_attempts
before insert or update on public.assignment_definitions
for each row execute function private.fill_assignment_attempts();
create trigger practice_definitions_fill_attempts
before insert or update on public.practice_definitions
for each row execute function private.fill_practice_attempts();

update public.assignment_definitions set second_deadline = null;
update public.practice_definitions set third_deadline_on = null;

alter table public.assignment_definitions
  alter column second_deadline set not null,
  alter column third_deadline set not null;

-- En individuell frist gjelder ett bestemt forsøk. De som finnes fra før, ble
-- gitt for den ene fristen som fantes. Praksis bruker samme tabell.
alter table public.assignment_deadline_overrides
  add column attempt_number smallint not null default 1
    constraint assignment_deadline_overrides_attempt_valid
    check (attempt_number between 1 and 3);
alter table public.assignment_deadline_overrides
  alter column attempt_number drop default;

create function private.attempt_deadlines(
  target_enrollment_id uuid,
  target_activity_id uuid
)
returns timestamptz[]
language sql
stable
security definer
set search_path = ''
as $$
  select array_agg(
    coalesce(
      (
        select deadline_override.deadline
        from public.assignment_deadline_overrides as deadline_override
        where deadline_override.enrollment_id = target_enrollment_id
          and deadline_override.activity_id = target_activity_id
          and deadline_override.attempt_number = course.attempt
        order by deadline_override.created_at desc, deadline_override.id desc
        limit 1
      ),
      course.deadline
    )
    order by course.attempt
  )
  from (
    select attempt.number as attempt, attempt.deadline
    from public.assignment_definitions as definition
    cross join lateral (values
      (1, definition.default_deadline),
      (2, definition.second_deadline),
      (3, definition.third_deadline)
    ) as attempt (number, deadline)
    where definition.activity_id = target_activity_id
    union all
    -- Praksisfristen er en dato og gjelder ut dagen i norsk tid.
    select attempt.number,
      (attempt.day + time '23:59') at time zone 'Europe/Oslo'
    from public.practice_definitions as definition
    cross join lateral (values
      (1, definition.deadline_on),
      (2, definition.next_review_on),
      (3, definition.third_deadline_on)
    ) as attempt (number, day)
    where definition.activity_id = target_activity_id
  ) as course
$$;

-- Hvilket forsøk deltakeren er på. Hver levering bruker ett forsøk, og det
-- gjør også hver frist som går ut uten levering.
--   attempt   forsøket som er i gang, eller det siste når alle er brukt
--   deadline  fristen for det forsøket
--   pending   levert og ikke sendt tilbake
--   exhausted ingen forsøk igjen
create function private.attempt_state(
  target_enrollment_id uuid,
  target_activity_id uuid,
  at_time timestamptz default now()
)
returns table (
  attempt smallint,
  deadline timestamptz,
  deadlines timestamptz[],
  pending boolean,
  exhausted boolean
)
language plpgsql
stable
security definer
set search_path = ''
as $$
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
    );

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
    -- Eksamener kurslæreren registrerer selv (DAT).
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

create or replace function private.effective_assignment_deadline(
  target_enrollment_id uuid,
  target_activity_id uuid
)
returns timestamptz
language sql
stable
security definer
set search_path = ''
as $$
  select state.deadline
  from private.attempt_state(target_enrollment_id, target_activity_id) as state
$$;

-- Samme svar til alle sidene: hvilket forsøk, hvilken frist, og om det er
-- stopp. Rader kommer bare for påmeldinger brukeren har lov til å se.
create function public.list_enrollment_attempts(target_enrollment_ids uuid[])
returns table (
  enrollment_id uuid,
  activity_id uuid,
  kind text,
  attempt smallint,
  deadline timestamptz,
  deadlines timestamptz[],
  pending boolean,
  exhausted boolean
)
language sql
stable
security definer
set search_path = ''
as $$
  select enrollment.id, activity.id, activity.activity_type::text, state.attempt, state.deadline,
    state.deadlines, state.pending, state.exhausted
  from public.enrollments as enrollment
  join public.learning_paths as path
    on path.course_run_id = enrollment.course_run_id
  join public.activities as activity
    on activity.learning_path_id = path.id
    and activity.activity_type in ('assignment', 'practice')
  cross join lateral private.attempt_state(enrollment.id, activity.id) as state
  where enrollment.id = any (target_enrollment_ids)
    and (
      (select auth.role()) = 'service_role'
      or enrollment.profile_id = (select private.current_profile_id())
      or (select private.is_administrator())
      or private.has_course_role(
        enrollment.course_run_id,
        array['course_teacher', 'course_lead']::public.portal_role[])
    )
$$;

-- Stoppen ligger på selve leveringen, så den gjelder uansett hvor den kommer
-- fra (også når veilederen sender praksisen videre).
create function private.require_attempt_left()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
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

create trigger assignment_submission_versions_require_attempt
before insert on public.assignment_submission_versions
for each row execute function private.require_attempt_left();
create trigger practice_submissions_require_attempt
before insert on public.practice_submissions
for each row execute function private.require_attempt_left();

-- En ny frist fra kurslæreren gjelder forsøket som er i gang. Gis den i
-- vurderingen av en levering, gjelder den det neste forsøket.
create function private.assign_override_attempt()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  state record;
begin
  if new.attempt_number is not null then return new; end if;

  select * into state
  from private.attempt_state(new.enrollment_id, new.activity_id);
  new.attempt_number := coalesce(state.attempt, 1)
    + case when state.pending then 1 else 0 end;
  if state.exhausted or new.attempt_number > 3 then
    raise exception using errcode = '55000', message = 'ATTEMPTS_EXHAUSTED';
  end if;
  return new;
end;
$$;

create trigger assignment_deadline_overrides_assign_attempt
before insert on public.assignment_deadline_overrides
for each row execute function private.assign_override_attempt();

-- E-posten går bare når fristen gjelder nå. Endrer utdanningsansvarlig et
-- senere forsøk, ser deltakeren det i portalen.
create or replace function private.email_new_deadline()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if exists (
    select 1
    from private.attempt_state(new.enrollment_id, new.activity_id) as state
    where not state.exhausted
      and new.attempt_number = state.attempt
        + case when state.pending then 1 else 0 end
  ) then
    perform private.enqueue_participant_email(
      new.enrollment_id, 'new_deadline', new.id::text,
      jsonb_build_object(
        'deadlineAt', new.deadline,
        'path', private.student_activity_path(
          new.enrollment_id, new.activity_id)));
  end if;
  return new;
end;
$$;

-- Utdanningsansvarlig setter fristene for kurset, eller for én deltaker.
-- target_deadlines: [{"activityId": uuid, "dates": ["2027-11-01", …tre]}]
create function public.set_attempt_deadlines(
  target_course_run_id uuid,
  target_enrollment_id uuid,
  target_deadlines jsonb
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor_profile_id uuid := private.current_profile_id();
  item jsonb;
  target_activity_id uuid;
  target_path_id uuid;
  target_kind text;
  days date[];
  current_deadlines timestamptz[];
  attempt integer;
begin
  if actor_profile_id is null or not private.is_administrator() then
    raise exception using
      errcode = '42501', message = 'ATTEMPT_DEADLINES_FORBIDDEN';
  end if;
  if target_enrollment_id is not null and not exists (
    select 1 from public.enrollments as enrollment
    where enrollment.id = target_enrollment_id
      and enrollment.course_run_id = target_course_run_id
      and enrollment.status = 'active'
  ) then
    raise exception using
      errcode = '22023', message = 'ATTEMPT_DEADLINES_ENROLLMENT_INVALID';
  end if;

  for item in select * from jsonb_array_elements(target_deadlines) loop
    target_activity_id := (item ->> 'activityId')::uuid;
    select array_agg(day.value::date order by day.ordinality) into days
    from jsonb_array_elements_text(item -> 'dates')
      with ordinality as day (value, ordinality);

    select activity.learning_path_id, activity.activity_type::text
    into target_path_id, target_kind
    from public.activities as activity
    join public.learning_paths as path on path.id = activity.learning_path_id
    where activity.id = target_activity_id
      and path.course_run_id = target_course_run_id
      and activity.activity_type in ('assignment', 'practice');
    if target_path_id is null then
      raise exception using
        errcode = '22023', message = 'ATTEMPT_DEADLINES_ACTIVITY_INVALID';
    end if;

    if coalesce(array_length(days, 1), 0) <> 3
      or array_position(days, null) is not null
      or not (days[1] < days[2] and days[2] < days[3])
    then
      raise exception using
        errcode = '22023', message = 'ATTEMPT_DEADLINES_ORDER_INVALID';
    end if;

    if target_enrollment_id is not null then
      current_deadlines := private.attempt_deadlines(
        target_enrollment_id, target_activity_id);
      for attempt in 1..3 loop
        -- Bare det som er endret, blir en egen frist for deltakeren.
        if (current_deadlines[attempt] at time zone 'Europe/Oslo')::date
          is distinct from days[attempt]
        then
          insert into public.assignment_deadline_overrides (
            enrollment_id, course_run_id, learning_path_id, activity_id,
            deadline, reason, granted_by, attempt_number
          )
          values (
            target_enrollment_id, target_course_run_id, target_path_id,
            target_activity_id,
            (days[attempt] + time '23:59') at time zone 'Europe/Oslo',
            'Endret av utdanningsansvarlig', actor_profile_id, attempt
          );
        end if;
      end loop;
    elsif target_kind = 'practice' then
      update public.practice_definitions
      set deadline_on = days[1], next_review_on = days[2],
        third_deadline_on = days[3]
      where activity_id = target_activity_id;
    else
      update public.assignment_definitions
      set default_deadline = (days[1] + time '23:59') at time zone 'Europe/Oslo',
        second_deadline = (days[2] + time '23:59') at time zone 'Europe/Oslo',
        third_deadline = (days[3] + time '23:59') at time zone 'Europe/Oslo'
      where activity_id = target_activity_id;
    end if;
  end loop;

  insert into public.audit_events (
    actor_profile_id, action, entity_type, entity_id, after_data
  )
  values (
    actor_profile_id, 'attempt_deadlines.set',
    case when target_enrollment_id is null then 'course_run' else 'enrollment' end,
    coalesce(target_enrollment_id, target_course_run_id)::text,
    jsonb_build_object('deadlines', target_deadlines)
  );
end;
$$;

-- Fristene følger med når et læringsløp kopieres.
create or replace function public.copy_learning_path(
  source_course_run_id uuid,
  target_course_run_id uuid
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor_profile_id uuid;
  source_path uuid;
  new_path uuid := gen_random_uuid();
  module_map jsonb := '{}'::jsonb;
  activity_map jsonb := '{}'::jsonb;
  item record;
  new_id uuid;
  new_quiz uuid;
  day_shift integer;
  year_shift integer;
begin
  actor_profile_id := private.current_profile_id();

  if actor_profile_id is null or not private.is_administrator() then
    raise exception using
      errcode = '42501', message = 'LEARNING_PATH_COPY_FORBIDDEN';
  end if;

  if source_course_run_id = target_course_run_id then
    raise exception using
      errcode = '22023', message = 'LEARNING_PATH_COPY_SAME_COURSE';
  end if;

  -- Lås målkurset, så to samtidige kall ikke gir to løp.
  perform 1
  from public.course_runs
  where id = target_course_run_id
  for update;

  if not found then
    raise exception using
      errcode = '22023', message = 'LEARNING_PATH_COPY_TARGET_NOT_FOUND';
  end if;

  if exists (
    select 1 from public.learning_paths
    where course_run_id = target_course_run_id
  ) then
    raise exception using
      errcode = '22023', message = 'LEARNING_PATH_COPY_TARGET_HAS_PATH';
  end if;

  select id into source_path
  from public.learning_paths
  where course_run_id = source_course_run_id
    and status = 'published'
  order by published_at desc
  limit 1;

  if source_path is null then
    raise exception using
      errcode = '22023', message = 'LEARNING_PATH_COPY_SOURCE_NOT_PUBLISHED';
  end if;

  -- Frister følger kursstarten: et kurs som starter 300 dager senere får
  -- fristene sine 300 dager senere, ellers ville alle vært passert.
  select
    target.starts_on - source.starts_on,
    (extract(year from target.starts_on) - extract(year from source.starts_on))::integer
  into day_shift, year_shift
  from public.course_runs as source, public.course_runs as target
  where source.id = source_course_run_id
    and target.id = target_course_run_id;

  insert into public.learning_paths (id, course_run_id, title, status, created_by)
  select new_path, target_course_run_id, title, 'draft', actor_profile_id
  from public.learning_paths
  where id = source_path;

  for item in
    select * from public.modules where learning_path_id = source_path
  loop
    new_id := gen_random_uuid();
    module_map := module_map || jsonb_build_object(item.id::text, new_id);

    insert into public.modules
      (id, learning_path_id, title, description, sort_order, before_session_number)
    values
      (new_id, new_path, item.title, item.description, item.sort_order,
       item.before_session_number);
  end loop;

  for item in
    select * from public.activities where learning_path_id = source_path
  loop
    new_id := gen_random_uuid();
    activity_map := activity_map || jsonb_build_object(item.id::text, new_id);

    insert into public.activities
      (id, learning_path_id, module_id, title, description, activity_type,
       completion_mode, content_item_id, required, weight, sort_order,
       external_url, learning_objectives)
    values
      (new_id, new_path, (module_map ->> item.module_id::text)::uuid,
       item.title, item.description, item.activity_type, item.completion_mode,
       item.content_item_id, item.required, item.weight, item.sort_order,
       item.external_url, item.learning_objectives);
  end loop;

  insert into public.activity_prerequisites
    (learning_path_id, activity_id, prerequisite_activity_id)
  select new_path,
    (activity_map ->> activity_id::text)::uuid,
    (activity_map ->> prerequisite_activity_id::text)::uuid
  from public.activity_prerequisites
  where learning_path_id = source_path;

  insert into public.assignment_definitions
    (activity_id, assessment_scale, default_deadline, second_deadline,
     third_deadline, instructions, created_by)
  select (activity_map ->> activity_id::text)::uuid, assessment_scale,
    default_deadline + make_interval(days => day_shift),
    second_deadline + make_interval(days => day_shift),
    third_deadline + make_interval(days => day_shift), instructions,
    actor_profile_id
  from public.assignment_definitions
  where activity_map ? activity_id::text;

  insert into public.practice_definitions
    (activity_id, required_minutes, max_planning_minutes, approval_mode,
     auto_delay_hours, created_by, electives_required, deadline_on,
     next_review_on, third_deadline_on, target_groups)
  select (activity_map ->> activity_id::text)::uuid, required_minutes,
    max_planning_minutes, approval_mode, auto_delay_hours, actor_profile_id,
    electives_required,
    -- Praksisfristen er en fast dato (1. november, ellers 1. februar). Den
    -- flyttes hele år, aldri med antall dager mellom kursstartene.
    (deadline_on + make_interval(years => year_shift))::date,
    (next_review_on + make_interval(years => year_shift))::date,
    (third_deadline_on + make_interval(years => year_shift))::date,
    target_groups
  from public.practice_definitions
  where activity_map ? activity_id::text;

  insert into public.practice_requirements
    (activity_id, kind, title, description, min_minutes, max_planning_percent,
     sort_order)
  select (activity_map ->> activity_id::text)::uuid, kind, title, description,
    min_minutes, max_planning_percent, sort_order
  from public.practice_requirements
  where activity_map ? activity_id::text;

  for item in
    select * from public.quiz_definitions
    where activity_map ? activity_id::text
      and is_published
  loop
    new_quiz := gen_random_uuid();

    insert into public.quiz_definitions
      (id, activity_id, revision_number, title, pass_percent, max_attempts,
       retry_delay_hours, is_published, created_by, published_at)
    values
      (new_quiz, (activity_map ->> item.activity_id::text)::uuid,
       item.revision_number, item.title, item.pass_percent, item.max_attempts,
       item.retry_delay_hours, true, actor_profile_id, now());

    insert into public.quiz_question_links
      (quiz_definition_id, question_version_id, sort_order)
    select new_quiz, question_version_id, sort_order
    from public.quiz_question_links
    where quiz_definition_id = item.id;
  end loop;

  -- Innhold og ressurser kurset viser: samme publiserte revisjoner som
  -- kildekurset. Uten bindingene nekter publiseringen (innhold ikke bundet).
  insert into public.course_content_bindings
    (course_run_id, content_item_id, content_revision_id, bound_by)
  select target_course_run_id, content_item_id, content_revision_id,
    actor_profile_id
  from public.course_content_bindings
  where course_run_id = source_course_run_id
  on conflict (course_run_id, content_item_id) do nothing;

  insert into public.course_resource_bindings
    (course_run_id, resource_item_id, resource_revision_id, bound_by)
  select target_course_run_id, resource_item_id, resource_revision_id,
    actor_profile_id
  from public.course_resource_bindings
  where course_run_id = source_course_run_id
  on conflict (course_run_id, resource_item_id) do nothing;

  -- Publiser med den vanlige funksjonen, slik at deltakere som alt er meldt
  -- på målkurset får progresjonsradene sine.
  perform public.publish_learning_path(new_path, actor_profile_id);

  insert into public.audit_events (
    actor_profile_id, action, entity_type, entity_id, after_data
  )
  values (
    actor_profile_id,
    'learning_path.copied',
    'learning_path',
    new_path::text,
    jsonb_build_object(
      'sourceCourseRunId', source_course_run_id,
      'targetCourseRunId', target_course_run_id
    )
  );

  return new_path;
end;
$$;

-- Påminnelsene følger fristen for forsøket som er i gang.
create or replace function public.enqueue_automatic_reminders(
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
      (state.deadline at time zone 'Europe/Oslo')::date as due_on
    from recipients as recipient
    join public.activities as activity
      on activity.learning_path_id = recipient.learning_path_id
      and activity.required
      and activity.activity_type in ('assignment', 'practice')
    cross join lateral private.attempt_state(
      recipient.enrollment_id, activity.id, reminder_now) as state
    where not state.exhausted
      and not exists (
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

revoke all on function private.fill_assignment_attempts() from public, anon, authenticated;
revoke all on function private.fill_practice_attempts() from public, anon, authenticated;
revoke all on function private.attempt_deadlines(uuid, uuid) from public, anon, authenticated;
revoke all on function private.attempt_state(uuid, uuid, timestamptz) from public, anon, authenticated;
revoke all on function private.require_attempt_left() from public, anon, authenticated;
revoke all on function private.assign_override_attempt() from public, anon, authenticated;
revoke all on function public.list_enrollment_attempts(uuid[]) from public, anon;
grant execute on function public.list_enrollment_attempts(uuid[]) to authenticated, service_role;
revoke all on function public.set_attempt_deadlines(uuid, uuid, jsonb) from public, anon;
grant execute on function public.set_attempt_deadlines(uuid, uuid, jsonb) to authenticated;
