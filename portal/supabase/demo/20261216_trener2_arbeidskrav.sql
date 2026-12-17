-- Trener 2 · 2026: to arbeidskrav som innleveringer, med frist i studieløpet.
--   Arbeidskrav 1: Praksis               frist 15. juni 2026
--   Arbeidskrav 2: D-plane og geometri   frist 30. september 2026
-- Bestilt av Sivert 2026-12-16. Instruksjonstekstene er plassholdere.
--
-- KUN FOR DEMODATABASEN. Et publisert læringsløp er låst (triggeren
-- require_draft_learning_structure). I stedet for å lage en ny utgave av
-- løpet, og miste deltakernes fullføringer, settes løpet kort til kladd i
-- samme transaksjon, de nye radene legges inn, og løpet publiseres igjen.
-- I ekte drift skal dette gjøres som en ny utgave av løpet.
-- Krever 20261215_trener2_pensum.sql. Trygg å kjøre flere ganger.

do $$
declare
  run_id constant uuid := 'b1020000-0000-0000-0000-000000000001';
  path_id constant uuid := 'a2a00000-0000-0000-0000-000000000002';
  module_id constant uuid := 'a2b10000-0000-0000-0000-000000000005';
  ak1_id constant uuid := 'a2c40000-0000-0000-0000-000000000001';
  ak2_id constant uuid := 'a2c40000-0000-0000-0000-000000000002';
  admin_id constant uuid := 'c0000000-0000-0000-0000-000000000001';
  original_published_by uuid;
  original_published_at timestamptz;
  enrollment_record record;
begin
  if exists (select 1 from public.activities where id = ak1_id) then
    return;
  end if;

  select published_by, published_at
  into original_published_by, original_published_at
  from public.learning_paths
  where id = path_id and status = 'published';

  if original_published_at is null then
    raise exception 'Trener 2-løpet % er ikke publisert', path_id;
  end if;

  update public.learning_paths
  set status = 'draft', published_by = null, published_at = null
  where id = path_id;

  insert into public.modules (id, learning_path_id, title, description, sort_order)
  values (
    module_id, path_id, 'Arbeidskrav',
    'Innleveringene som må være godkjent for å bestå Trener 2.', 5
  );

  insert into public.activities (
    id, learning_path_id, module_id, title, description, activity_type,
    completion_mode, external_url, learning_objectives, required, weight, sort_order
  )
  values
    (ak1_id, path_id, module_id, 'Arbeidskrav 1: Praksis', null,
     'assignment', 'submission_approved', null, '{}'::text[], true, 1, 1),
    (ak2_id, path_id, module_id, 'Arbeidskrav 2: D-plane og geometri', null,
     'assignment', 'submission_approved', null, '{}'::text[], true, 1, 2);

  insert into public.assignment_definitions (
    activity_id, assessment_scale, default_deadline, instructions, created_by
  )
  values
    (ak1_id, 'pass_fail', '2026-06-15 23:59:00+02',
     'Last opp dokumentasjonen av praksisen din. Kurslæreren vurderer innleveringen til godkjent eller ikke godkjent.',
     admin_id),
    (ak2_id, 'pass_fail', '2026-09-30 23:59:00+02',
     'Last opp besvarelsen om D-plane og svinggeometri. Kurslæreren vurderer innleveringen til godkjent eller ikke godkjent.',
     admin_id);

  update public.learning_paths
  set status = 'published',
      published_by = original_published_by,
      published_at = original_published_at
  where id = path_id;

  for enrollment_record in
    select enrollment.id
    from public.enrollments as enrollment
    where enrollment.course_run_id = run_id
      and enrollment.status in ('active', 'completed')
  loop
    perform private.refresh_enrollment_progress(enrollment_record.id, path_id);
  end loop;
end;
$$;
