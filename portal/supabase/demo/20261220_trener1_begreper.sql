-- Trener 1: Begreper fra Trenerløypa i læringsløpet, med kontrollspørsmål.
-- Bestilt av Sivert 2026-12-20: «Samme på Trener 1» for
-- https://trenerloypa.vercel.app/trener-1/pensum. Fire av de fem scrollene lå
-- inne fra før (20261218_trener1_pensum.sql); Begreper manglet. Den legges
-- først i temaet Golfteknikk, foran Ballfluktslovene, med fem
-- kontrollspørsmål (80 %, ubegrenset antall forsøk, ingen ventetid).
-- Kilde: https://trenerloypa.vercel.app/pensum/trenerloypa.json (nivå
-- trener-1, samling «pensum»). Spørsmålene er UTKAST skrevet ut fra siden
-- 2026-12-20 og er ikke faglig godkjent.
--
-- Gjelder alle Trener 1-løp som har temaet Golfteknikk med Ballfluktslovene:
-- Fana GK (b1010000-…-05) med faste id-er, de andre kursene med nye id-er.
--
-- KUN FOR DEMODATABASEN. Løpene er publisert og låst. Som i
-- 20261218_trener1_pensum.sql settes hvert løp kort til kladd i samme
-- transaksjon. Krever 20261218_trener1_pensum.sql. Trygg å kjøre flere ganger.

do $$
declare
  fana_run constant uuid := 'b1010000-0000-0000-0000-000000000005';
  admin_id constant uuid := 'c0000000-0000-0000-0000-000000000001';
  url constant text := 'https://trenerloypa.vercel.app/trener-1/pensum/begreper/';
  target record;
  lesson_id uuid;
  quiz_id uuid;
  definition_id uuid;
  enrollment_record record;
begin
  insert into public.question_versions (
    id, question_key, version_number, prompt, options, correct_option_id,
    points, created_by, created_at, published_at
  )
  values
    ('a1d00000-0000-0000-0000-000000000021', 't1-begreper-1', 1, 'Hva er club path?', '[{"id": "a", "label": "Retningen bladet peker i balltreffet"}, {"id": "b", "label": "Retningen køllehodet beveger seg i, målt i balltreffet mot mållinjen"}, {"id": "c", "label": "Retningen ballen starter i"}]'::jsonb, 'b', 1, admin_id, now(), now()),
    ('a1d00000-0000-0000-0000-000000000022', 't1-begreper-2', 1, 'Face to path er pluss for en høyrehendt spiller. Hva gjør ballen?', '[{"id": "a", "label": "Den skrur til høyre"}, {"id": "b", "label": "Den skrur til venstre"}, {"id": "c", "label": "Den går rett"}]'::jsonb, 'a', 1, admin_id, now(), now()),
    ('a1d00000-0000-0000-0000-000000000023', 't1-begreper-3', 1, 'Hvor ligger launch direction?', '[{"id": "a", "label": "Mellom face angle og club path, nærmest club path"}, {"id": "b", "label": "Alltid i samme retning som club path"}, {"id": "c", "label": "Mellom face angle og club path, nærmest face angle"}]'::jsonb, 'c', 1, admin_id, now(), now()),
    ('a1d00000-0000-0000-0000-000000000024', 't1-begreper-4', 1, 'Hva er launch angle?', '[{"id": "a", "label": "Retningen ballen starter i, målt mot mållinjen"}, {"id": "b", "label": "Vinkelen ballen starter med, målt mot horisonten"}, {"id": "c", "label": "Loftet bladet har i balltreffet"}]'::jsonb, 'b', 1, admin_id, now(), now()),
    ('a1d00000-0000-0000-0000-000000000025', 't1-begreper-5', 1, 'Attack angle er minus. Hva betyr det?', '[{"id": "a", "label": "Køllehodet beveger seg opp og treffer ballen på vei opp"}, {"id": "b", "label": "Bladet er lukket i balltreffet"}, {"id": "c", "label": "Køllehodet beveger seg ned og treffer ballen på vei ned"}]'::jsonb, 'c', 1, admin_id, now(), now())
  on conflict (id) do nothing;

  for target in
    select run.id as run_id, path.id as path_id, path.published_by,
      path.published_at, module.id as module_id
    from public.course_runs as run
    join public.learning_paths as path on path.course_run_id = run.id
    join public.modules as module on module.learning_path_id = path.id
    where path.status = 'published'
      and module.title = 'Golfteknikk'
      and exists (
        select 1 from public.activities as a
        where a.module_id = module.id
          and a.external_url = 'https://trenerloypa.vercel.app/trener-1/pensum/ballfluktslovene/'
      )
      and not exists (
        select 1 from public.activities as a
        where a.learning_path_id = path.id and a.external_url = url
      )
    order by run.id
  loop
    if target.run_id = fana_run then
      lesson_id := 'a1c20000-0000-0000-0000-000000000005';
      quiz_id := 'a1c30000-0000-0000-0000-000000000005';
      definition_id := 'a1e00000-0000-0000-0000-000000000005';
    else
      lesson_id := gen_random_uuid();
      quiz_id := gen_random_uuid();
      definition_id := gen_random_uuid();
    end if;

    update public.learning_paths
    set status = 'draft', published_by = null, published_at = null
    where id = target.path_id;

    -- Ballfluktslovene flyttes to plasser ned, så Begreper kommer først.
    update public.activities set sort_order = sort_order + 100
    where module_id = target.module_id;
    update public.activities set sort_order = sort_order - 98
    where module_id = target.module_id;

    insert into public.activities (
      id, learning_path_id, module_id, title, description, activity_type,
      completion_mode, external_url, learning_objectives, required, weight, sort_order
    )
    values
      (lesson_id, target.path_id, target.module_id, 'Begreper',
        'De sju Trackman-begrepene på Trener 1, hvert med en figur av det ekte 7-jernet.',
        'lesson', 'reach_end', url,
        array['Kjenne face angle, club path, face to path, launch direction, launch angle, dynamic loft og attack angle.'],
        false, 1, 1),
      (quiz_id, target.path_id, target.module_id, 'Kontrollspørsmål: Begreper',
        null, 'quiz', 'quiz_pass', null, '{}'::text[], true, 1, 2);

    insert into public.quiz_definitions (
      id, activity_id, revision_number, title, pass_percent, max_attempts,
      retry_delay_hours, is_published, created_by, created_at, published_at
    )
    values (
      definition_id, quiz_id, 1, 'Kontrollspørsmål: Begreper', 100, null, 0,
      true, admin_id, now(), now()
    );

    insert into public.quiz_question_links (quiz_definition_id, question_version_id, sort_order)
    select definition_id,
      format('a1d00000-0000-0000-0000-%s', lpad((20 + n)::text, 12, '0'))::uuid,
      row_number() over (order by n)
    from generate_series(1, 5) as n
    -- Fire av fem spørsmål brukes (Sivert 29.12.2026).
    where n <> 3;

    update public.learning_paths
    set status = 'published',
        published_by = target.published_by,
        published_at = target.published_at
    where id = target.path_id;

    for enrollment_record in
      select enrollment.id
      from public.enrollments as enrollment
      where enrollment.course_run_id = target.run_id
        and enrollment.status in ('active', 'completed')
    loop
      perform private.refresh_enrollment_progress(enrollment_record.id, target.path_id);
    end loop;
  end loop;
end;
$$;
