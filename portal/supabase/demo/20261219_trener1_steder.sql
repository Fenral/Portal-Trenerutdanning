-- Trener 1: stedene for kursene, og samme læringsløp på alle.
-- Bestilt av Sivert 2026-12-19: Trener 1 skal ha kurs i Stavanger, Hardanger,
-- Aalesund, Stjørdal, Losby, Hof, Onsøy, Kristiansand og Kjekstad, i tillegg
-- til Oslo og demokurset Fana GK.
--
-- KUN FOR DEMODATABASEN, uten ekte deltakere. seed.sql røres ikke, fordi
-- testene bruker de gamle stedsnavnene. De fem demokursene på steder som ikke
-- er med lenger, får nye steder (samme id, samlinger og demodeltakere), og to
-- nye kurs legges til. Alle Trener 1-kurs uten læringsløp får en kopi av
-- løpet på Fana GK (moduler, temaer, kontrollspørsmål og praksis). Spørsmålene
-- deles, de kopieres ikke.
--
-- Krever 20261216_praksis_arbeidskrav.sql og 20261218_trener1_pensum.sql.
-- Trygg å kjøre flere ganger.

do $$
declare
  t1_template constant uuid := 'a1000000-0000-0000-0000-000000000001';
  source_run constant uuid := 'b1010000-0000-0000-0000-000000000005';
  source_path uuid;
  target record;
  new_path uuid;
  module_map jsonb;
  activity_map jsonb;
  item record;
  new_id uuid;
  new_quiz uuid;
begin
  -- 1. Nye steder på demokursene som ikke er med lenger.
  for target in
    select * from (values
      ('b1010000-0000-0000-0000-000000000001'::uuid, 'Kristiansand GK'),
      ('b1010000-0000-0000-0000-000000000006'::uuid, 'Hardanger GK'),
      ('b1010000-0000-0000-0000-000000000007'::uuid, 'Aalesunds GK'),
      ('b1010000-0000-0000-0000-000000000008'::uuid, 'Stjørdal GK'),
      ('b1010000-0000-0000-0000-000000000009'::uuid, 'Losby GK')
    ) as v(run_id, place)
  loop
    update public.course_runs
    set title = 'Trener 1 · ' || target.place, location_name = target.place
    where id = target.run_id
      and title is distinct from 'Trener 1 · ' || target.place;

    update public.course_sessions
    set location_text = target.place
    where course_run_id = target.run_id
      and session_type = 'regular'
      and location_text is distinct from target.place;
  end loop;

  -- 2. To nye kurs: Hof GK og Kjekstad GK.
  insert into public.course_runs
    (id, template_id, title, start_year, location_name, starts_on, ends_on, status)
  values
    ('b1010000-0000-0000-0000-000000000010', t1_template, 'Trener 1 · Hof GK', 2026, 'Hof GK', '2026-05-08', '2026-09-27', 'active'),
    ('b1010000-0000-0000-0000-000000000011', t1_template, 'Trener 1 · Kjekstad GK', 2026, 'Kjekstad GK', '2026-05-15', '2026-09-20', 'active')
  on conflict (id) do nothing;

  insert into public.course_sessions
    (id, course_run_id, title, starts_at, ends_at, location_text, sort_order, session_type, is_required)
  values
    ('f1010000-0000-0000-0010-000000000001', 'b1010000-0000-0000-0000-000000000010', 'Samling 1', '2026-05-08T09:00:00+02:00', '2026-05-10T16:00:00+02:00', 'Hof GK', 1, 'regular', true),
    ('f1010000-0000-0000-0010-000000000002', 'b1010000-0000-0000-0000-000000000010', 'Ungdomsdriven', '2026-07-01T09:00:00+02:00', '2026-07-03T16:00:00+02:00', 'Hafjell GK', 2, 'youth_drive', false),
    ('f1010000-0000-0000-0010-000000000003', 'b1010000-0000-0000-0000-000000000010', 'Samling 2', '2026-09-26T09:00:00+02:00', '2026-09-27T16:00:00+02:00', 'Hof GK', 3, 'regular', true),
    ('f1010000-0000-0000-0011-000000000001', 'b1010000-0000-0000-0000-000000000011', 'Samling 1', '2026-05-15T09:00:00+02:00', '2026-05-17T16:00:00+02:00', 'Kjekstad GK', 1, 'regular', true),
    ('f1010000-0000-0000-0011-000000000002', 'b1010000-0000-0000-0000-000000000011', 'Ungdomsdriven', '2026-07-01T09:00:00+02:00', '2026-07-03T16:00:00+02:00', 'Hafjell GK', 2, 'youth_drive', false),
    ('f1010000-0000-0000-0011-000000000003', 'b1010000-0000-0000-0000-000000000011', 'Samling 2', '2026-09-19T09:00:00+02:00', '2026-09-20T16:00:00+02:00', 'Kjekstad GK', 3, 'regular', true)
  on conflict (id) do nothing;

  -- 3. Samme læringsløp som Fana GK på alle Trener 1-kurs uten løp.
  select id into source_path
  from public.learning_paths
  where course_run_id = source_run and status = 'published'
  order by published_at desc
  limit 1;

  if source_path is null then
    raise exception 'Fana GK har ikke et publisert læringsløp: kjør 20261216_praksis_arbeidskrav.sql og 20261218_trener1_pensum.sql først';
  end if;

  for target in
    select run.id
    from public.course_runs as run
    where run.template_id = t1_template
      and run.id <> source_run
      and not exists (
        select 1 from public.learning_paths as path where path.course_run_id = run.id
      )
  loop
    new_path := gen_random_uuid();
    module_map := '{}'::jsonb;
    activity_map := '{}'::jsonb;

    insert into public.learning_paths (id, course_run_id, title, status, created_by)
    select new_path, target.id, title, 'draft', created_by
    from public.learning_paths where id = source_path;

    for item in select * from public.modules where learning_path_id = source_path loop
      new_id := gen_random_uuid();
      module_map := module_map || jsonb_build_object(item.id::text, new_id);
      insert into public.modules
        (id, learning_path_id, title, description, sort_order, before_session_number)
      values
        (new_id, new_path, item.title, item.description, item.sort_order, item.before_session_number);
    end loop;

    for item in select * from public.activities where learning_path_id = source_path loop
      new_id := gen_random_uuid();
      activity_map := activity_map || jsonb_build_object(item.id::text, new_id);
      insert into public.activities
        (id, learning_path_id, module_id, title, description, activity_type, completion_mode,
         content_item_id, required, weight, sort_order, external_url, learning_objectives)
      values
        (new_id, new_path, (module_map ->> item.module_id::text)::uuid, item.title, item.description,
         item.activity_type, item.completion_mode, item.content_item_id, item.required, item.weight,
         item.sort_order, item.external_url, item.learning_objectives);
    end loop;

    insert into public.activity_prerequisites (learning_path_id, activity_id, prerequisite_activity_id)
    select new_path,
      (activity_map ->> activity_id::text)::uuid,
      (activity_map ->> prerequisite_activity_id::text)::uuid
    from public.activity_prerequisites where learning_path_id = source_path;

    insert into public.assignment_definitions
      (activity_id, assessment_scale, default_deadline, instructions, created_by)
    select (activity_map ->> activity_id::text)::uuid, assessment_scale, default_deadline, instructions, created_by
    from public.assignment_definitions
    where activity_map ? activity_id::text;

    insert into public.practice_definitions
      (activity_id, required_minutes, max_planning_minutes, approval_mode, auto_delay_hours, created_by,
       electives_required, deadline_on, next_review_on, target_groups)
    select (activity_map ->> activity_id::text)::uuid, required_minutes, max_planning_minutes, approval_mode,
      auto_delay_hours, created_by, electives_required, deadline_on, next_review_on, target_groups
    from public.practice_definitions
    where activity_map ? activity_id::text;

    insert into public.practice_requirements
      (activity_id, kind, title, description, min_minutes, max_planning_percent, sort_order)
    select (activity_map ->> activity_id::text)::uuid, kind, title, description, min_minutes,
      max_planning_percent, sort_order
    from public.practice_requirements
    where activity_map ? activity_id::text;

    for item in
      select * from public.quiz_definitions
      where activity_map ? activity_id::text and is_published
    loop
      new_quiz := gen_random_uuid();
      insert into public.quiz_definitions
        (id, activity_id, revision_number, title, pass_percent, max_attempts, retry_delay_hours,
         is_published, created_by, published_at)
      values
        (new_quiz, (activity_map ->> item.activity_id::text)::uuid, item.revision_number, item.title,
         item.pass_percent, item.max_attempts, item.retry_delay_hours, true, item.created_by, now());

      insert into public.quiz_question_links (quiz_definition_id, question_version_id, sort_order)
      select new_quiz, question_version_id, sort_order
      from public.quiz_question_links where quiz_definition_id = item.id;
    end loop;

    update public.learning_paths
    set status = 'published',
      published_by = (select published_by from public.learning_paths where id = source_path),
      published_at = now()
    where id = new_path;
  end loop;
end
$$;
