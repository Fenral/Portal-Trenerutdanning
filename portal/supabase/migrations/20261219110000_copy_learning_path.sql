-- Kopier læringsløpet fra ett kurs til et annet.
--
-- Læringsløp (moduler, temaer, arbeidskrav, praksis og kontrollspørsmål)
-- hører til én kursgjennomføring. Et nytt kurs er derfor tomt til det får et
-- løp. Denne funksjonen lar utdanningsansvarlig gi et nytt kurs samme løp som
-- et eksisterende, slik at «opprett kurs» gir et kurs som kan brukes.
--
-- Spørsmålene (question_versions) deles og kopieres ikke; alt annet kopieres,
-- slik at endringer i ett kurs ikke påvirker et annet. Besvarelser, oppmøte
-- og andre persondata følger aldri med.

create function public.copy_learning_path(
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
  select target.starts_on - source.starts_on into day_shift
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
    electives_required, deadline_on + day_shift, next_review_on + day_shift,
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

revoke all on function public.copy_learning_path(uuid, uuid) from public;
revoke all on function public.copy_learning_path(uuid, uuid) from anon;
grant execute on function public.copy_learning_path(uuid, uuid) to authenticated;
