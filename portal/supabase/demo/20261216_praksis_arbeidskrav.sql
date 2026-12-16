-- Praksis i klubb med arbeidskrav for Trener 1 og Trener 2.
-- Kravene er hentet fra NGFs studieplaner (bilder fra Sivert 2026-12-16).
-- Timene i høyre kolonne i studieplanen brukes ikke (besluttet av Sivert):
-- alt som føres har timer og teller mot totalen, og bare praksiskravet har et
-- timeminimum.
--
--   Trener 1: 45 t totalt. Obligatorisk: Praksis (min. 25 t med barn og/eller
--             nybegynnere) og Observert økt. Velg minst 2 av 5.
--   Trener 2: 75 t totalt. Obligatorisk: Praksis (min. 40 t med egen junior-
--             eller treningsgruppe), Periodeplan og Observert økt. Velg minst
--             2 av 6.
--
-- Frist 1. november i kursåret, neste mulighet til godkjenning 1. februar.
--
-- KUN FOR DEMODATABASEN. Trener 2-løpet er publisert og låst. Som i
-- 20261216_trener2_arbeidskrav.sql settes det kort til kladd i samme
-- transaksjon, slik at deltakernes fullføringer beholdes. I ekte drift skal
-- dette gjøres som en ny utgave av løpet.
-- Trener 1 · Fana GK hadde ikke noe læringsløp. Her får det et løp med bare
-- praksisen, slik at Trener 1-siden kan vises (demobruker Marius Kvale).
--
-- Eksempeløktene, veilederne og vedtakene er oppdiktet. Krever migrasjonen
-- 20261216090000_practice_requirements.sql. Trygg å kjøre flere ganger.

do $$
declare
  admin_id constant uuid := 'c0000000-0000-0000-0000-000000000001';
  teacher_t1_id constant uuid := 'c0000000-0000-0000-0000-000000000002';
  lead_t2_id constant uuid := 'c0000000-0000-0000-0000-000000000003';

  t1_run constant uuid := 'b1010000-0000-0000-0000-000000000005';
  t1_path constant uuid := 'a1a00000-0000-0000-0000-000000000005';
  t1_module constant uuid := 'a1b10000-0000-0000-0000-000000000005';
  t1_activity constant uuid := 'a1c50000-0000-0000-0000-000000000005';
  t1_student constant uuid := 'c0000000-0000-0000-0000-000000000015';

  t2_run constant uuid := 'b1020000-0000-0000-0000-000000000001';
  t2_path constant uuid := 'a2a00000-0000-0000-0000-000000000002';
  t2_module constant uuid := 'a2b10000-0000-0000-0000-000000000006';
  t2_activity constant uuid := 'a2c50000-0000-0000-0000-000000000001';
  t2_student constant uuid := 'c0000000-0000-0000-0000-000000000008';

  t1_enrollment uuid;
  t2_enrollment uuid;
  original_published_by uuid;
  original_published_at timestamptz;
  enrollment_record record;
begin
  if exists (select 1 from public.activities where id = t1_activity) then
    return;
  end if;

  select id into t1_enrollment from public.enrollments
  where course_run_id = t1_run and profile_id = t1_student;
  select id into t2_enrollment from public.enrollments
  where course_run_id = t2_run and profile_id = t2_student;

  ---------------------------------------------------------------------------
  -- Trener 1 · Fana GK: nytt løp med praksisen.
  ---------------------------------------------------------------------------
  insert into public.learning_paths (id, course_run_id, title, status, created_by)
  values (t1_path, t1_run, 'Trener 1 · praksis', 'draft', admin_id);

  insert into public.modules (id, learning_path_id, title, description, sort_order)
  values (
    t1_module, t1_path, 'Praksis i klubb',
    'Praksis i egen klubb etter samling 1. Føres økt for økt i portalen.', 1
  );

  insert into public.activities (
    id, learning_path_id, module_id, title, description, activity_type,
    completion_mode, external_url, learning_objectives, required, weight, sort_order
  )
  values (
    t1_activity, t1_path, t1_module, 'Praksis i klubb',
    '45 timer praksis, med to obligatoriske arbeidskrav og minst to valgfrie.',
    'practice', 'practice_approved', null, '{}'::text[], true, 1, 1
  );

  insert into public.practice_definitions (
    activity_id, required_minutes, max_planning_minutes, approval_mode,
    created_by, electives_required, deadline_on, next_review_on, target_groups
  )
  values (
    t1_activity, 45 * 60, 45 * 60, 'manual_review', admin_id, 2,
    '2026-11-01', '2027-02-01',
    array['Barn (6–12 år)', 'Juniorer (13–19 år)', 'Voksne nybegynnere',
          'Viderekomne voksne', 'Paragolf', 'Blandet gruppe']
  );

  insert into public.practice_requirements (
    id, activity_id, kind, title, description, min_minutes, sort_order
  )
  values
    ('a1f50000-0000-0000-0000-000000000001', t1_activity, 'mandatory', 'Praksis',
     'Minimum 25 timer trening med barn og/eller nybegynnere i en norsk golfklubb. Inntil 20 % kan være planlegging og evaluering. Øktene skal utfordre både på golf og person.',
     25 * 60, 1),
    ('a1f50000-0000-0000-0000-000000000002', t1_activity, 'mandatory', 'Observert økt',
     'Lede én økt observert av trener, veileder eller kontaktperson, med tilbakemelding etter NGFs vurderingsskjema. Lag observasjonsskjema.',
     null, 2),
    ('a1f50000-0000-0000-0000-000000000003', t1_activity, 'elective', 'Observere hovedtrener',
     'Observere to økter ledet av klubbens PGA-trener.', null, 3),
    ('a1f50000-0000-0000-0000-000000000004', t1_activity, 'elective', 'Nybegynneropplæring',
     'Assistere på et VTG-kurs eller nybegynnerkurs, og selv lede minst én økt i kurset.', null, 4),
    ('a1f50000-0000-0000-0000-000000000005', t1_activity, 'elective', 'Stjernejakt',
     'Planlegge, lede og evaluere 2 dager med stjernejakt for barn.', null, 5),
    ('a1f50000-0000-0000-0000-000000000006', t1_activity, 'elective', 'Tilpasset økt',
     'Tilpasse og lede en økt for en gruppe med særskilte behov: paragolf, voksne nybegynnere eller svært ulikt nivå.', null, 6),
    ('a1f50000-0000-0000-0000-000000000007', t1_activity, 'elective', 'Klubbaktivitet',
     'Bidra på en banecamp, familiedag eller medlemsaktivitet, og beskrive trenerens rolle i klubben.', null, 7);

  update public.learning_paths
  set status = 'published', published_by = admin_id, published_at = now()
  where id = t1_path;

  -- Kurslæreren i demoen følger opp Fana GK.
  if not exists (
    select 1 from public.role_assignments
    where profile_id = teacher_t1_id and course_run_id = t1_run
      and role = 'course_teacher' and revoked_at is null
  ) then
    insert into public.role_assignments (profile_id, role, course_run_id, granted_by)
    values (teacher_t1_id, 'course_teacher', t1_run, admin_id);
  end if;

  ---------------------------------------------------------------------------
  -- Trener 2 · 2026: praksisen som eget tema i det publiserte løpet.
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

  insert into public.modules (id, learning_path_id, title, description, sort_order)
  values (
    t2_module, t2_path, 'Praksis i klubb',
    'Praksis med egen gruppe gjennom sesongen: plan før sesongstart, gjennomføring mellom samling 1 og 2, evaluering før samling 3.',
    6
  );

  insert into public.activities (
    id, learning_path_id, module_id, title, description, activity_type,
    completion_mode, external_url, learning_objectives, required, weight, sort_order
  )
  values (
    t2_activity, t2_path, t2_module, 'Praksis i klubb',
    '75 timer praksis, med tre obligatoriske arbeidskrav og minst to valgfrie.',
    'practice', 'practice_approved', null, '{}'::text[], true, 1, 1
  );

  insert into public.practice_definitions (
    activity_id, required_minutes, max_planning_minutes, approval_mode,
    created_by, electives_required, deadline_on, next_review_on, target_groups
  )
  values (
    t2_activity, 75 * 60, 75 * 60, 'manual_review', admin_id, 2,
    '2026-11-01', '2027-02-01',
    array['Egen juniorgruppe', 'Egen treningsgruppe voksne', 'Barn (6–12 år)',
          'Jentegruppe', 'Paragolf', 'Blandet gruppe']
  );

  insert into public.practice_requirements (
    id, activity_id, kind, title, description, min_minutes, sort_order
  )
  values
    ('a2f50000-0000-0000-0000-000000000001', t2_activity, 'mandatory', 'Praksis',
     'Minimum 40 timer trening med egen junior- eller treningsgruppe i en norsk golfklubb gjennom sesongen. Inntil 20 % kan være planlegging og evaluering. Øktene skal følge periodeplanen og utfordre spillerne teknisk, taktisk, fysisk og mentalt.',
     40 * 60, 1),
    ('a2f50000-0000-0000-0000-000000000002', t2_activity, 'mandatory', 'Periodeplan',
     'Lage en periodeplan for egen gruppe eller utøver, forankret i klubbens sportslige plan.', null, 2),
    ('a2f50000-0000-0000-0000-000000000003', t2_activity, 'mandatory', 'Observert økt',
     'Lede to økter med differensiering for ulike nivåer, observert av veileder eller kontaktperson, med tilbakemelding etter NGFs vurderingsskjema og egen selvvurdering.',
     null, 3),
    ('a2f50000-0000-0000-0000-000000000004', t2_activity, 'elective', 'Turnering',
     'Planlegge, gjennomføre og evaluere en turnering.', null, 4),
    ('a2f50000-0000-0000-0000-000000000005', t2_activity, 'elective', 'Observere hovedtrener',
     'Observere tre økter ledet av klubbens PGA-trener.', null, 5),
    ('a2f50000-0000-0000-0000-000000000006', t2_activity, 'elective', 'Fysisk trening',
     'Lede to golfspesifikke fysiske økter (oppvarming, styrke, mobilitet) med skadeforebyggende fokus.', null, 6),
    ('a2f50000-0000-0000-0000-000000000007', t2_activity, 'elective', 'Tilpasset trening',
     'Planlegge og lede en økt for en gruppe med svært ulikt nivå eller spillere med nedsatt funksjonsevne (paragolf).', null, 7),
    ('a2f50000-0000-0000-0000-000000000008', t2_activity, 'elective', 'Jenter i golf',
     'Planlegge og gjennomføre et tiltak som gjør at jenter trives og blir i golfen, for eksempel en jentegruppe eller jentesamling.', null, 8),
    ('a2f50000-0000-0000-0000-000000000009', t2_activity, 'elective', 'Klubbarbeid',
     'Delta i juniorkomité eller holde et foreldremøte om gruppas plan og klubbens støtteordninger.', null, 9);

  update public.learning_paths
  set status = 'published',
      published_by = original_published_by,
      published_at = original_published_at
  where id = t2_path;

  ---------------------------------------------------------------------------
  -- Eksempelpraksis: Marius (T1) og Henrik (T2).
  ---------------------------------------------------------------------------
  if t1_enrollment is not null then
    insert into public.practice_supervisors (enrollment_id, full_name, role_title, club_name, email)
    values (t1_enrollment, 'Kari Nordby', 'PGA-hovedtrener', 'Fana GK', 'kari.nordby@nivaa.invalid')
    on conflict (enrollment_id) do nothing;

    insert into public.practice_elective_choices (enrollment_id, requirement_id, chosen_by, chosen_at)
    values
      (t1_enrollment, 'a1f50000-0000-0000-0000-000000000003', t1_student, '2026-05-02 10:00+02'),
      (t1_enrollment, 'a1f50000-0000-0000-0000-000000000005', t1_student, '2026-05-02 10:01+02');

    insert into public.practice_entries (
      enrollment_id, course_run_id, learning_path_id, activity_id, occurred_on,
      minutes, category, description, idempotency_key, created_by, created_at,
      requirement_id, target_group
    )
    select t1_enrollment, t1_run, t1_path, t1_activity, entry.occurred_on::date,
      entry.minutes, entry.category::public.practice_category, entry.theme,
      gen_random_uuid(), t1_student, entry.occurred_on::date + time '20:00',
      entry.requirement_id::uuid, entry.target_group
    from (values
      ('2026-05-05', 90, 'delivery', 'Putting: avstandskontroll med lek', 'a1f50000-0000-0000-0000-000000000001', 'Barn (6–12 år)'),
      ('2026-05-12', 90, 'delivery', 'Chip og pitch: landingssoner', 'a1f50000-0000-0000-0000-000000000001', 'Barn (6–12 år)'),
      ('2026-05-14', 120, 'delivery', 'Grunnslag med jern', 'a1f50000-0000-0000-0000-000000000001', 'Voksne nybegynnere'),
      ('2026-05-19', 60, 'planning', 'Plan for vårens barnegruppe', 'a1f50000-0000-0000-0000-000000000001', 'Barn (6–12 år)'),
      ('2026-05-26', 90, 'delivery', 'Bunker: ut på første forsøk', 'a1f50000-0000-0000-0000-000000000001', 'Barn (6–12 år)'),
      ('2026-06-02', 120, 'delivery', 'Fra range til bane: tre hull', 'a1f50000-0000-0000-0000-000000000001', 'Voksne nybegynnere'),
      ('2026-06-09', 90, 'delivery', 'Driver og utslag med mål', 'a1f50000-0000-0000-0000-000000000001', 'Barn (6–12 år)'),
      ('2026-06-16', 120, 'delivery', 'Golfvett og regler på banen', 'a1f50000-0000-0000-0000-000000000001', 'Voksne nybegynnere'),
      ('2026-08-11', 90, 'delivery', 'Putting: lese green med lek', 'a1f50000-0000-0000-0000-000000000001', 'Barn (6–12 år)'),
      ('2026-08-18', 60, 'planning', 'Evaluering av vårsesongen', 'a1f50000-0000-0000-0000-000000000001', 'Barn (6–12 år)'),
      ('2026-08-25', 120, 'delivery', 'Kort spill: konkurranse i par', 'a1f50000-0000-0000-0000-000000000001', 'Barn (6–12 år)'),
      ('2026-09-01', 90, 'delivery', 'Jern fra fairway', 'a1f50000-0000-0000-0000-000000000001', 'Voksne nybegynnere'),
      ('2026-09-09', 90, 'delivery', 'Grunnslag med jern, filmet', 'a1f50000-0000-0000-0000-000000000002', 'Voksne nybegynnere'),
      ('2026-09-10', 60, 'planning', 'Observasjonsskjema og selvvurdering', 'a1f50000-0000-0000-0000-000000000002', 'Voksne nybegynnere'),
      ('2026-05-21', 90, 'delivery', 'Observerte Kari: juniorgruppe, putting', 'a1f50000-0000-0000-0000-000000000003', 'Juniorer (13–19 år)'),
      ('2026-06-04', 90, 'delivery', 'Observerte Kari: elitegruppe, wedge', 'a1f50000-0000-0000-0000-000000000003', 'Juniorer (13–19 år)'),
      ('2026-09-12', 60, 'planning', 'Stjernejakt: planlegge stasjoner', 'a1f50000-0000-0000-0000-000000000005', 'Barn (6–12 år)'),
      ('2026-09-14', 180, 'delivery', 'Stjernejakt dag 1: chip og putt', 'a1f50000-0000-0000-0000-000000000005', 'Barn (6–12 år)'),
      ('2026-06-20', 240, 'delivery', 'Familiedag: stasjon for de minste', null, 'Blandet gruppe'),
      ('2026-08-30', 120, 'delivery', 'Juniortrening: banespill', null, 'Juniorer (13–19 år)')
    ) as entry(occurred_on, minutes, category, theme, requirement_id, target_group);

    insert into public.practice_requirement_events (enrollment_id, requirement_id, status, note, actor_profile_id, occurred_at)
    values
      (t1_enrollment, 'a1f50000-0000-0000-0000-000000000003', 'submitted',
       'Observerte to økter med Kari. Refleksjonen ligger i notatene.', t1_student, '2026-06-05 21:00+02'),
      (t1_enrollment, 'a1f50000-0000-0000-0000-000000000003', 'approved',
       null, teacher_t1_id, '2026-06-08 09:30+02'),
      (t1_enrollment, 'a1f50000-0000-0000-0000-000000000002', 'submitted',
       'Økta ble filmet. Kari har fylt ut NGFs vurderingsskjema.', t1_student, '2026-09-11 20:15+02');
  end if;

  if t2_enrollment is not null then
    insert into public.practice_supervisors (enrollment_id, full_name, role_title, club_name, email)
    values (t2_enrollment, 'Ola Haugen', 'PGA-hovedtrener', 'Losby GK', 'ola.haugen@nivaa.invalid')
    on conflict (enrollment_id) do nothing;

    insert into public.practice_elective_choices (enrollment_id, requirement_id, chosen_by, chosen_at)
    values
      (t2_enrollment, 'a2f50000-0000-0000-0000-000000000004', t2_student, '2026-04-02 10:00+02'),
      (t2_enrollment, 'a2f50000-0000-0000-0000-000000000008', t2_student, '2026-04-02 10:01+02');

    insert into public.practice_entries (
      enrollment_id, course_run_id, learning_path_id, activity_id, occurred_on,
      minutes, category, description, idempotency_key, created_by, created_at,
      requirement_id, target_group
    )
    select t2_enrollment, t2_run, t2_path, t2_activity, entry.occurred_on::date,
      entry.minutes, entry.category::public.practice_category, entry.theme,
      gen_random_uuid(), t2_student, entry.occurred_on::date + time '20:00',
      entry.requirement_id::uuid, entry.target_group
    from (values
      ('2026-03-28', 240, 'planning', 'Periodeplan for juniorgruppa 2026', 'a2f50000-0000-0000-0000-000000000002', 'Egen juniorgruppe'),
      ('2026-04-14', 120, 'delivery', 'Sesongstart: testing og mål', 'a2f50000-0000-0000-0000-000000000001', 'Egen juniorgruppe'),
      ('2026-04-21', 120, 'delivery', 'Teknikk: low point og balltreff', 'a2f50000-0000-0000-0000-000000000001', 'Egen juniorgruppe'),
      ('2026-04-28', 120, 'delivery', 'Kort spill: wedgeavstander', 'a2f50000-0000-0000-0000-000000000001', 'Egen juniorgruppe'),
      ('2026-05-05', 90, 'planning', 'Planlegging av mai-blokka', 'a2f50000-0000-0000-0000-000000000001', 'Egen juniorgruppe'),
      ('2026-05-12', 120, 'delivery', 'Banestrategi: spill mot ellipsen', 'a2f50000-0000-0000-0000-000000000001', 'Egen juniorgruppe'),
      ('2026-05-19', 120, 'delivery', 'Putting under press', 'a2f50000-0000-0000-0000-000000000001', 'Egen juniorgruppe'),
      ('2026-05-26', 120, 'delivery', 'Mental trening: rutine før slaget', 'a2f50000-0000-0000-0000-000000000001', 'Egen juniorgruppe'),
      ('2026-06-02', 120, 'delivery', 'Fysisk: mobilitet og rotasjon', 'a2f50000-0000-0000-0000-000000000001', 'Egen juniorgruppe'),
      ('2026-06-09', 120, 'delivery', 'Teknikk: svinggeometri med driver', 'a2f50000-0000-0000-0000-000000000001', 'Egen juniorgruppe'),
      ('2026-06-16', 120, 'delivery', 'Bane: ni hull med strategikort', 'a2f50000-0000-0000-0000-000000000001', 'Egen juniorgruppe'),
      ('2026-08-11', 120, 'delivery', 'Høstblokk: testing på nytt', 'a2f50000-0000-0000-0000-000000000001', 'Egen juniorgruppe'),
      ('2026-08-18', 120, 'delivery', 'Kort spill: konkurranser', 'a2f50000-0000-0000-0000-000000000001', 'Egen juniorgruppe'),
      ('2026-08-25', 120, 'delivery', 'Differensiert økt: tre nivåer, putting', 'a2f50000-0000-0000-0000-000000000003', 'Egen juniorgruppe'),
      ('2026-09-01', 120, 'delivery', 'Differensiert økt: tre nivåer, jern', 'a2f50000-0000-0000-0000-000000000003', 'Egen juniorgruppe'),
      ('2026-06-20', 360, 'delivery', 'Klubbmesterskap junior: gjennomføring', 'a2f50000-0000-0000-0000-000000000004', 'Egen juniorgruppe'),
      ('2026-06-18', 120, 'planning', 'Klubbmesterskap junior: plan og evaluering', 'a2f50000-0000-0000-0000-000000000004', 'Egen juniorgruppe'),
      ('2026-05-30', 180, 'delivery', 'Jentesamling: golf og grilling', 'a2f50000-0000-0000-0000-000000000008', 'Jentegruppe'),
      ('2026-07-04', 240, 'delivery', 'Sommerleir: assistent', null, 'Barn (6–12 år)')
    ) as entry(occurred_on, minutes, category, theme, requirement_id, target_group);

    insert into public.practice_requirement_events (enrollment_id, requirement_id, status, note, actor_profile_id, occurred_at)
    values
      (t2_enrollment, 'a2f50000-0000-0000-0000-000000000002', 'submitted',
       'Periodeplanen er lastet opp i notatene og avstemt med Ola.', t2_student, '2026-03-30 21:00+02'),
      (t2_enrollment, 'a2f50000-0000-0000-0000-000000000002', 'approved',
       null, lead_t2_id, '2026-04-02 08:30+02'),
      (t2_enrollment, 'a2f50000-0000-0000-0000-000000000004', 'submitted',
       'Klubbmesterskapet for juniorer, 18 deltakere.', t2_student, '2026-06-22 21:00+02'),
      (t2_enrollment, 'a2f50000-0000-0000-0000-000000000004', 'approved',
       null, lead_t2_id, '2026-06-24 10:00+02'),
      (t2_enrollment, 'a2f50000-0000-0000-0000-000000000003', 'submitted',
       'To differensierte økter, observert av Ola.', t2_student, '2026-09-02 21:00+02'),
      (t2_enrollment, 'a2f50000-0000-0000-0000-000000000003', 'revision_required',
       'Selvvurderingen mangler. Legg den inn som notat og send på nytt.', lead_t2_id, '2026-09-05 11:00+02');
  end if;

  for enrollment_record in
    select enrollment.id, enrollment.course_run_id
    from public.enrollments as enrollment
    where enrollment.course_run_id in (t1_run, t2_run)
      and enrollment.status in ('active', 'completed')
  loop
    perform private.refresh_enrollment_progress(
      enrollment_record.id,
      case when enrollment_record.course_run_id = t1_run then t1_path else t2_path end
    );
  end loop;
end;
$$;
