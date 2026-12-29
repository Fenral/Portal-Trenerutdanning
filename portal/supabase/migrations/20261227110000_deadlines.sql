-- Frister (punkt 4 i ferdigstillingen av brukerreisen).
--
-- 1. Kurslæreren kan gi en deltaker ny eksamensfrist også når ingenting er
--    levert. Før kunne fristen bare flyttes sammen med en vurdering.
-- 2. Praksisfristen beholder datoen når et læringsløp kopieres.

create function public.grant_assignment_deadline(
  target_enrollment_id uuid,
  target_activity_id uuid,
  target_deadline timestamptz,
  target_reason text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor_profile_id uuid;
  enrollment_record public.enrollments%rowtype;
  target_path_id uuid;
  submission_status public.assignment_submission_status;
begin
  actor_profile_id := private.current_profile_id();

  select enrollment.* into enrollment_record
  from public.enrollments as enrollment
  where enrollment.id = target_enrollment_id;

  if actor_profile_id is null
    or enrollment_record.id is null
    or not (
      private.is_administrator()
      or private.has_course_role(
        enrollment_record.course_run_id,
        array['course_teacher', 'course_lead']::public.portal_role[]
      )
    )
  then
    raise exception using
      errcode = '42501', message = 'ASSIGNMENT_DEADLINE_FORBIDDEN';
  end if;

  select activity.learning_path_id into target_path_id
  from public.activities as activity
  join public.learning_paths as path on path.id = activity.learning_path_id
  join public.assignment_definitions as definition
    on definition.activity_id = activity.id
  where activity.id = target_activity_id
    and path.course_run_id = enrollment_record.course_run_id;

  select submission.status into submission_status
  from public.assignment_submissions as submission
  where submission.enrollment_id = target_enrollment_id
    and submission.activity_id = target_activity_id;

  -- Er arbeidet levert eller vurdert, gis ny frist i vurderingen.
  if enrollment_record.status <> 'active'
    or target_path_id is null
    or submission_status in ('submitted', 'approved', 'graded')
  then
    raise exception using
      errcode = '55000', message = 'ASSIGNMENT_DEADLINE_STATE_INVALID';
  end if;

  if target_deadline is null
    or target_deadline <= clock_timestamp()
    or char_length(btrim(coalesce(target_reason, ''))) not between 3 and 1000
  then
    raise exception using
      errcode = '22023', message = 'ASSIGNMENT_DEADLINE_OVERRIDE_INVALID';
  end if;

  insert into public.assignment_deadline_overrides (
    enrollment_id, course_run_id, learning_path_id, activity_id, deadline,
    reason, granted_by
  )
  values (
    target_enrollment_id, enrollment_record.course_run_id, target_path_id,
    target_activity_id, target_deadline, btrim(target_reason), actor_profile_id
  );

  insert into public.audit_events (
    actor_profile_id, action, entity_type, entity_id, after_data
  )
  values (
    actor_profile_id, 'assignment.deadline_granted', 'enrollment',
    target_enrollment_id::text,
    jsonb_build_object(
      'activityId', target_activity_id, 'deadline', target_deadline)
  );
end;
$$;

revoke all on function public.grant_assignment_deadline(uuid, uuid, timestamptz, text)
  from public, anon;
grant execute on function public.grant_assignment_deadline(uuid, uuid, timestamptz, text)
  to authenticated;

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
    (activity_id, assessment_scale, default_deadline, instructions, created_by)
  select (activity_map ->> activity_id::text)::uuid, assessment_scale,
    default_deadline + make_interval(days => day_shift), instructions,
    actor_profile_id
  from public.assignment_definitions
  where activity_map ? activity_id::text;

  insert into public.practice_definitions
    (activity_id, required_minutes, max_planning_minutes, approval_mode,
     auto_delay_hours, created_by, electives_required, deadline_on,
     next_review_on, target_groups)
  select (activity_map ->> activity_id::text)::uuid, required_minutes,
    max_planning_minutes, approval_mode, auto_delay_hours, actor_profile_id,
    electives_required,
    -- Praksisfristen er en fast dato (1. november, ellers 1. februar). Den
    -- flyttes hele år, aldri med antall dager mellom kursstartene.
    (deadline_on + make_interval(years => year_shift))::date,
    (next_review_on + make_interval(years => year_shift))::date,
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
