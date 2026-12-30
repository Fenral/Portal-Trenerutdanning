-- Studieplanene for 2027 (lastet opp av Sivert 2026-12-18): eksamener og
-- praksiskrav slik at de vises i læringsløpet og på Studieplan-siden.
--
--   Trener 2: «Arbeidskrav» heter nå «Eksamen» (Sivert: «Vi har fjernet
--             arbeidskrav og kaller det eksamen»). Arbeidskrav 1: Praksis
--             fjernes, siden praksisloggen dekker det. D-plane og geometri
--             blir eksamen, og Periodeplan kommer til.
--   Trener 3: praksis med 90 t, minst 45 t, fire obligatoriske krav og
--             minst 3 av 6 valgfrie. Eksamenene DAT, Årsplan del 1 og
--             Årsplan del 2. DAT registreres av kurslæreren (deltakeren
--             leverer ingenting). Praksisfristen er ikke avklart og står
--             tom.
--
-- Eksamenene er innleveringer i et tema som heter «Eksamen»; portalen
-- kjenner dem igjen på temanavnet. Forsøk telles ikke (Sivert 18.12).
--
-- KUN FOR DEMODATABASEN. Publiserte løp er låst; som i de andre demofilene
-- settes løpet kort til kladd i samme transaksjon. Datoene er i 2026 som
-- resten av demoen. Krever 20261216_trener2_arbeidskrav.sql og
-- 20261216_praksis_arbeidskrav.sql. Trygg å kjøre flere ganger.

do $$
declare
  admin_id constant uuid := 'c0000000-0000-0000-0000-000000000001';

  t2_path constant uuid := 'a2a00000-0000-0000-0000-000000000002';
  t2_exam_module constant uuid := 'a2b10000-0000-0000-0000-000000000005';
  t2_ak1 constant uuid := 'a2c40000-0000-0000-0000-000000000001';
  t2_dplane constant uuid := 'a2c40000-0000-0000-0000-000000000002';
  t2_periodeplan constant uuid := 'a2c40000-0000-0000-0000-000000000003';

  t3_path constant uuid := 'a3000000-0000-0000-0000-000000000001';
  t3_practice constant uuid := 'a3200000-0000-0000-0000-000000000005';
  t3_exam_module constant uuid := 'a3b10000-0000-0000-0000-000000000001';
  t3_dat constant uuid := 'a3c40000-0000-0000-0000-000000000001';
  t3_arsplan1 constant uuid := 'a3c40000-0000-0000-0000-000000000002';
  t3_arsplan2 constant uuid := 'a3c40000-0000-0000-0000-000000000003';

  original_published_by uuid;
  original_published_at timestamptz;
  enrollment_record record;
begin
  if exists (select 1 from public.activities where id = t2_periodeplan) then
    return;
  end if;

  ---------------------------------------------------------------------------
  -- Trener 2
  ---------------------------------------------------------------------------
  select published_by, published_at
  into original_published_by, original_published_at
  from public.learning_paths
  where id = t2_path and status = 'published';
  if original_published_at is null then
    raise exception 'Trener 2-løpet % er ikke publisert', t2_path;
  end if;

  update public.learning_paths
  set status = 'draft', published_by = null, published_at = null
  where id = t2_path;

  update public.modules
  set title = 'Eksamen',
      description = 'Eksamenene vurderes til godkjent eller ikke godkjent. Du har tre forsøk på hver.'
  where id = t2_exam_module;

  delete from public.assignment_deadline_overrides where activity_id = t2_ak1;
  delete from public.assignment_definitions where activity_id = t2_ak1;
  delete from public.activities where id = t2_ak1;

  update public.activities
  set title = 'D-plane og geometri',
      description = 'Lag en video der du presenterer D-plane og svinggeometri.',
      sort_order = 1
  where id = t2_dplane;
  update public.assignment_definitions
  set instructions = 'Last opp en video der du presenterer D-plane og svinggeometri. Eksamenen vurderes til godkjent eller ikke godkjent.'
  where activity_id = t2_dplane;

  insert into public.activities (
    id, learning_path_id, module_id, title, description, activity_type,
    completion_mode, external_url, learning_objectives, required, weight, sort_order
  )
  values (
    t2_periodeplan, t2_path, t2_exam_module, 'Periodeplan',
    'Lag sammen med utøveren minst to langsiktige mål over to måneder: ett for golfferdigheter og ett for livsferdigheter.',
    'assignment', 'submission_approved', null, '{}'::text[], true, 1, 2
  );
  insert into public.assignment_definitions (
    activity_id, assessment_scale, default_deadline, instructions, created_by
  )
  values (
    t2_periodeplan, 'pass_fail', '2026-10-15 23:59:00+02',
    'Last opp periodeplanen med minst to langsiktige mål over to måneder, laget sammen med utøveren: ett mål for golfferdigheter og ett for livsferdigheter. Eksamenen vurderes til godkjent eller ikke godkjent.',
    admin_id
  );

  update public.learning_paths
  set status = 'published',
      published_by = original_published_by,
      published_at = original_published_at
  where id = t2_path;

  ---------------------------------------------------------------------------
  -- Trener 3
  ---------------------------------------------------------------------------
  select published_by, published_at
  into original_published_by, original_published_at
  from public.learning_paths
  where id = t3_path and status = 'published';
  if original_published_at is null then
    raise exception 'Trener 3-løpet % er ikke publisert', t3_path;
  end if;

  update public.learning_paths
  set status = 'draft', published_by = null, published_at = null
  where id = t3_path;

  update public.activities
  set title = 'Praksis i klubb',
      description = '90 timer praksis over to sesonger, med fire obligatoriske arbeidskrav og minst tre valgfrie.'
  where id = t3_practice;

  update public.practice_definitions
  set required_minutes = 90 * 60,
      max_planning_minutes = 90 * 60,
      electives_required = 3,
      deadline_on = null,
      next_review_on = null,
      target_groups = array['Prestasjonsgruppe', 'Juniorelite', 'Enkeltspiller',
        'Voksne på ulike nivåer', 'Trenerteam', 'Paragolf']
  where activity_id = t3_practice;

  insert into public.practice_requirements (
    id, activity_id, kind, title, description, min_minutes, sort_order
  )
  values
    ('a3f50000-0000-0000-0000-000000000001', t3_practice, 'mandatory', 'Praksis',
     'Minimum 45 timer trening med spillere eller grupper i en norsk golfklubb over to sesonger. Inntil 20 % kan være planlegging, analyse og evaluering. Praksisen skal også omfatte leksjoner for spillere på ulike nivåer.',
     45 * 60, 1),
    ('a3f50000-0000-0000-0000-000000000002', t3_practice, 'mandatory', 'Kapasitetsanalyse',
     'Teste og analysere minst én spiller (statistikk, launch monitor, fysiske tester) og lage en kapasitetsanalyse med tiltak.', null, 2),
    ('a3f50000-0000-0000-0000-000000000003', t3_practice, 'mandatory', 'Årsplan',
     'Lage, følge opp og evaluere en periodisert årsplan, teknisk plan og turneringsplan for en spiller eller gruppe.', null, 3),
    ('a3f50000-0000-0000-0000-000000000004', t3_practice, 'mandatory', 'Leksjonspraksis',
     'Gi ti individuelle leksjoner til spillere på ulike nivåer, med leksjonsplan og oppfølging. To av leksjonene observeres av kontaktperson eller hovedtrener.', null, 4),
    ('a3f50000-0000-0000-0000-000000000005', t3_practice, 'elective', 'Coaching i konkurranse',
     'Følge spillere i to turneringer: forberedelse, coaching under og utviklingssamtale etter.', null, 5),
    ('a3f50000-0000-0000-0000-000000000006', t3_practice, 'elective', 'Observasjon av trener',
     'Observere fire leksjoner eller gruppetreninger med en PGA-trener.', null, 6),
    ('a3f50000-0000-0000-0000-000000000007', t3_practice, 'elective', 'Veilede en trener',
     'Observere og veilede en Trener 1- eller Trener 2-deltaker i praksisen, og gi tilbakemelding etter NGFs vurderingsskjema.', null, 7),
    ('a3f50000-0000-0000-0000-000000000008', t3_practice, 'elective', 'Videreutdanning',
     'Videreutdanning i regi av PGA of Norway og NGF, for eksempel trenerkonferansen.', null, 8),
    ('a3f50000-0000-0000-0000-000000000009', t3_practice, 'elective', 'Future camp / RUM',
     'Bidra på en Future camp- eller RUM-samling: forberedelse, gjennomføring og evaluering.', null, 9),
    ('a3f50000-0000-0000-0000-000000000010', t3_practice, 'elective', 'Treningsleir',
     'Arrangere en treningsleir over minst tre dager: forberedelse, gjennomføring og evaluering.', null, 10)
  on conflict (id) do nothing;

  insert into public.modules (id, learning_path_id, title, description, sort_order)
  values (
    t3_exam_module, t3_path, 'Eksamen',
    'Eksamenene vurderes til godkjent eller ikke godkjent. Du har tre forsøk på hver.', 10
  )
  on conflict (id) do nothing;

  insert into public.activities (
    id, learning_path_id, module_id, title, description, activity_type,
    completion_mode, external_url, learning_objectives, required, weight, sort_order
  )
  values
    (t3_dat, t3_path, t3_exam_module, 'Demonstration Ability Test (DAT)',
     'Demonstrer ulike ballbaner og forklar D-plane, geometri og anatomi. Testen tar ca. 30 minutter og registreres av kurslæreren.',
     'assignment', 'submission_approved', null, '{}'::text[], true, 1, 1),
    (t3_arsplan1, t3_path, t3_exam_module, 'Årsplan del 1',
     'Lag en årsplan sammen med utøveren etter NGFs årsplanmal, basert på utøverens mål, forutsetninger og utviklingsbehov.',
     'assignment', 'submission_approved', null, '{}'::text[], true, 1, 2),
    (t3_arsplan2, t3_path, t3_exam_module, 'Årsplan del 2',
     'Gjennomfør et strukturert evalueringsmøte med utøveren du har fulgt gjennom året, bygd på årsplanen.',
     'assignment', 'submission_approved', null, '{}'::text[], true, 1, 3);

  insert into public.assignment_definitions (
    activity_id, assessment_scale, default_deadline, instructions, created_by
  )
  values
    (t3_dat, 'pass_fail', '2027-10-15 23:59:00+02',
     'DAT gjennomføres på samling. Administrator registrerer om testen er bestått. Du leverer ingenting her.',
     admin_id),
    (t3_arsplan1, 'pass_fail', '2027-03-01 23:59:00+01',
     'Last opp årsplanen du har laget sammen med utøveren etter NGFs årsplanmal.',
     admin_id),
    (t3_arsplan2, 'pass_fail', '2027-11-15 23:59:00+01',
     'Last opp referat fra evalueringsmøtet med utøveren, bygd på årsplanen dere har jobbet etter.',
     admin_id);

  update public.learning_paths
  set status = 'published',
      published_by = original_published_by,
      published_at = original_published_at
  where id = t3_path;

  for enrollment_record in
    select enrollment.id, learning_path.id as path_id
    from public.enrollments as enrollment
    join public.learning_paths as learning_path
      on learning_path.course_run_id = enrollment.course_run_id
      and learning_path.id in (t2_path, t3_path)
    where enrollment.status in ('active', 'completed')
  loop
    perform private.refresh_enrollment_progress(enrollment_record.id, enrollment_record.path_id);
  end loop;
end;
$$;
