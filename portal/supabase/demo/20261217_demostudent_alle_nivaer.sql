-- Demostudenten Henrik Aas (/test-login?as=student-t2) på alle tre nivåer.
-- Bestilt av Sivert 2026-12-17: «La den ha tilgang til Trener 1, 2 og 3, slik
-- at vi kan ha demo på alle der.»
--
--   Trener 1 · Fana GK        ny påmelding, med praksislogg (arbeidskrav)
--   Trener 2 · 2026           uendret (pensum, samlingsrute, praksis)
--   Trener 3 · 2026–2027      ny påmelding, med de tre første leksjonene fullført
--
-- Med tre kurs åpner Hjem kursvelgeren, og sidefeltet kan bytte kurs.
--
-- KUN FOR DEMODATABASEN (og lokal database med demodata). Trener 3-kullet har
-- 20 deltakere i seed.sql, og e2e-testen demo-cohort teller dem; denne fila
-- kjøres ikke av e2e. Øktene, veilederen og vedtakene er oppdiktet.
-- Krever 20261216_praksis_arbeidskrav.sql (Trener 1-løpet med praksis).
-- Trygg å kjøre flere ganger.

do $$
declare
  admin_id constant uuid := 'c0000000-0000-0000-0000-000000000001';
  teacher_t1_id constant uuid := 'c0000000-0000-0000-0000-000000000002';
  henrik_id constant uuid := 'c0000000-0000-0000-0000-000000000008';

  t1_run constant uuid := 'b1010000-0000-0000-0000-000000000005';
  t1_path constant uuid := 'a1a00000-0000-0000-0000-000000000005';
  t1_activity constant uuid := 'a1c50000-0000-0000-0000-000000000005';

  t3_run constant uuid := 'b1030000-0000-0000-0000-000000000001';
  t3_path constant uuid := 'a3000000-0000-0000-0000-000000000001';

  t1_enrollment uuid;
  t3_enrollment uuid;
begin
  if not exists (select 1 from public.profiles where id = henrik_id) then
    raise exception 'Fant ikke demostudenten Henrik Aas (%)', henrik_id;
  end if;
  if not exists (select 1 from public.activities where id = t1_activity) then
    raise exception 'Trener 1-praksisen mangler: kjør 20261216_praksis_arbeidskrav.sql først';
  end if;

  ---------------------------------------------------------------------------
  -- Påmeldinger og studentrolle.
  ---------------------------------------------------------------------------
  insert into public.enrollments (course_run_id, profile_id, status)
  values (t1_run, henrik_id, 'active'), (t3_run, henrik_id, 'active')
  on conflict (course_run_id, profile_id) do update set status = 'active';

  insert into public.role_assignments (profile_id, role, course_run_id, granted_by)
  select henrik_id, 'student', run_id, admin_id
  from unnest(array[t1_run, t3_run]) as run_id
  where not exists (
    select 1 from public.role_assignments
    where profile_id = henrik_id and role = 'student'
      and course_run_id = run_id and revoked_at is null
  );

  select id into t1_enrollment from public.enrollments
  where course_run_id = t1_run and profile_id = henrik_id;
  select id into t3_enrollment from public.enrollments
  where course_run_id = t3_run and profile_id = henrik_id;

  ---------------------------------------------------------------------------
  -- Trener 1: praksislogg. 28,5 av 45 t ført, praksiskravet (25 t) nådd,
  -- ett valgfritt krav godkjent, observert økt sendt inn.
  ---------------------------------------------------------------------------
  if not exists (select 1 from public.practice_entries where enrollment_id = t1_enrollment) then
    insert into public.practice_supervisors (enrollment_id, full_name, role_title, club_name, email)
    values (t1_enrollment, 'Ola Haugen', 'PGA-hovedtrener', 'Losby GK', 'ola.haugen@nivaa.invalid')
    on conflict (enrollment_id) do nothing;

    insert into public.practice_elective_choices (enrollment_id, requirement_id, chosen_by, chosen_at)
    values
      (t1_enrollment, 'a1f50000-0000-0000-0000-000000000004', henrik_id, '2026-05-01 10:00+02'),
      (t1_enrollment, 'a1f50000-0000-0000-0000-000000000007', henrik_id, '2026-05-01 10:01+02');

    insert into public.practice_entries (
      enrollment_id, course_run_id, learning_path_id, activity_id, occurred_on,
      minutes, category, description, idempotency_key, created_by, created_at,
      requirement_id, target_group
    )
    select t1_enrollment, t1_run, t1_path, t1_activity, entry.occurred_on::date,
      entry.minutes, entry.category::public.practice_category, entry.theme,
      gen_random_uuid(), henrik_id, entry.occurred_on::date + time '20:00',
      entry.requirement_id::uuid, entry.target_group
    from (values
      ('2026-05-04', 90, 'delivery', 'Putting: rull ballen i mål', 'a1f50000-0000-0000-0000-000000000001', 'Barn (6–12 år)'),
      ('2026-05-11', 90, 'delivery', 'Chip: fra frynsen til hullet', 'a1f50000-0000-0000-0000-000000000001', 'Barn (6–12 år)'),
      ('2026-05-13', 120, 'delivery', 'Grep, stilling og sikte', 'a1f50000-0000-0000-0000-000000000001', 'Voksne nybegynnere'),
      ('2026-05-18', 60, 'planning', 'Plan for barnegruppa i mai og juni', 'a1f50000-0000-0000-0000-000000000001', 'Barn (6–12 år)'),
      ('2026-05-25', 90, 'delivery', 'Pitch over hinder', 'a1f50000-0000-0000-0000-000000000001', 'Barn (6–12 år)'),
      ('2026-06-01', 120, 'delivery', 'Første runde på korthullsbanen', 'a1f50000-0000-0000-0000-000000000001', 'Voksne nybegynnere'),
      ('2026-06-08', 90, 'delivery', 'Driver: treff og balanse', 'a1f50000-0000-0000-0000-000000000001', 'Barn (6–12 år)'),
      ('2026-06-15', 120, 'delivery', 'Golfvett, sikkerhet og tempo', 'a1f50000-0000-0000-0000-000000000001', 'Voksne nybegynnere'),
      ('2026-08-10', 90, 'delivery', 'Putting: stigen', 'a1f50000-0000-0000-0000-000000000001', 'Barn (6–12 år)'),
      ('2026-08-17', 60, 'planning', 'Evaluering av vårsesongen', 'a1f50000-0000-0000-0000-000000000001', 'Barn (6–12 år)'),
      ('2026-08-24', 120, 'delivery', 'Kort spill: lagkonkurranse', 'a1f50000-0000-0000-0000-000000000001', 'Barn (6–12 år)'),
      ('2026-08-31', 90, 'delivery', 'Jern fra fairway', 'a1f50000-0000-0000-0000-000000000001', 'Voksne nybegynnere'),
      ('2026-09-07', 90, 'delivery', 'Chip og putt, filmet', 'a1f50000-0000-0000-0000-000000000002', 'Barn (6–12 år)'),
      ('2026-09-08', 60, 'planning', 'Observasjonsskjema og selvvurdering', 'a1f50000-0000-0000-0000-000000000002', 'Barn (6–12 år)'),
      ('2026-05-20', 120, 'delivery', 'Nybegynnerkurs: assistent økt 1', 'a1f50000-0000-0000-0000-000000000004', 'Voksne nybegynnere'),
      ('2026-05-27', 120, 'delivery', 'Nybegynnerkurs: ledet økt 3 (putting)', 'a1f50000-0000-0000-0000-000000000004', 'Voksne nybegynnere'),
      ('2026-06-21', 180, 'delivery', 'Familiedag: puttekonkurranse for alle', null, 'Blandet gruppe')
    ) as entry(occurred_on, minutes, category, theme, requirement_id, target_group);

    insert into public.practice_requirement_events (enrollment_id, requirement_id, status, note, actor_profile_id, occurred_at)
    values
      (t1_enrollment, 'a1f50000-0000-0000-0000-000000000004', 'submitted',
       'Assisterte på nybegynnerkurset og ledet økt 3 selv.', henrik_id, '2026-05-28 21:00+02'),
      (t1_enrollment, 'a1f50000-0000-0000-0000-000000000004', 'approved',
       null, teacher_t1_id, '2026-06-01 09:00+02'),
      (t1_enrollment, 'a1f50000-0000-0000-0000-000000000002', 'submitted',
       'Økta ble filmet. Ola har fylt ut NGFs vurderingsskjema.', henrik_id, '2026-09-09 20:30+02');
  end if;

  ---------------------------------------------------------------------------
  -- Trener 3: de tre første leksjonene fullført (som Selma i seed.sql).
  ---------------------------------------------------------------------------
  insert into public.activity_completions (
    enrollment_id, course_run_id, learning_path_id, activity_id,
    content_item_id, content_revision_id, source, completed_by, completed_at
  )
  select t3_enrollment, t3_run, t3_path, done.activity_id, done.content_item_id,
    done.content_revision_id, 'system', henrik_id, done.completed_at
  from (values
    ('a3200000-0000-0000-0000-000000000001'::uuid, 'a2000000-0000-0000-0000-000000000002'::uuid,
     'a2100000-0000-0000-0000-000000000003'::uuid, '2026-02-20T19:00:00+01:00'::timestamptz),
    ('a3200000-0000-0000-0000-000000000002'::uuid, 'a2000000-0000-0000-0000-000000000003'::uuid,
     'a2100000-0000-0000-0000-000000000005'::uuid, '2026-03-05T19:00:00+01:00'::timestamptz),
    ('a3200000-0000-0000-0000-000000000003'::uuid, 'a2000000-0000-0000-0000-000000000001'::uuid,
     'a2100000-0000-0000-0000-000000000001'::uuid, '2026-04-09T19:00:00+02:00'::timestamptz)
  ) as done(activity_id, content_item_id, content_revision_id, completed_at)
  where not exists (
    select 1 from public.activity_completions as existing
    where existing.enrollment_id = t3_enrollment
      and existing.activity_id = done.activity_id
  );

  perform private.refresh_enrollment_progress(t1_enrollment, t1_path);
  perform private.refresh_enrollment_progress(t3_enrollment, t3_path);
end;
$$;
