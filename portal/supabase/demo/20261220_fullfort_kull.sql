-- «Fullført» i demoen: et Trener 3-kull som er ferdig, med diplom klart.
--
-- Sivert 20.12.2026: «I demoen. Ha før start, midt i og fullført. Spesielt
-- viktig er det at alt står som fullført og at diplom er ferdig utfylt og
-- klar for å laste ned.» Bryteren i demomenyen bytter mellom:
--
--   Før start   Vilde Vår og Tor Trener 3 på Trener 3 · 2027–2028
--   Midt i      Selma Dahl og Liv Trener 3 på Trener 3 · 2026–2027
--   Fullført    Sara Solheim og Kim Trener 3 på Trener 3 · 2025–2026
--
-- Kullet gikk fra 16. februar 2025 til 22. mars 2026. Samlingene og
-- læringsløpet er kopiert fra 2026–2027-kullet og flyttet 364 dager bakover.
-- Alle deltakerne har gjort alt: hvert tema og hver aktivitet, godkjente
-- innleveringer, bestått kunnskapsprøve og eksamener, 90 timer praksis med
-- alle arbeidskrav godkjent, fullt oppmøte og universitetskravet. Diplomet
-- utstedes av databasens egen fullføringsregel (private.try_complete_enrollment)
-- og PDF-en lages første gang den åpnes.
--
-- KUN FOR DEMODATABASEN (og lokal database med demodata). Alle navn er
-- oppdiktet. Krever seed.sql og 20261218_studieplan_eksamen.sql; uten
-- 20261219_demodeltakere.sql blir Sara eneste deltaker. Trygg å kjøre flere
-- ganger.

do $$
declare
  admin_user constant uuid := 'd0000000-0000-0000-0000-000000000001';
  admin_id constant uuid := 'c0000000-0000-0000-0000-000000000001';
  sara_user constant uuid := 'd0000000-0000-0000-0000-000000000042';
  sara_id constant uuid := 'c0000000-0000-0000-0000-000000000042';
  kim_user constant uuid := 'd0000000-0000-0000-0000-000000000043';
  kim_id constant uuid := 'c0000000-0000-0000-0000-000000000043';

  source_run constant uuid := 'b1030000-0000-0000-0000-000000000001';
  t2_run constant uuid := 'b1020000-0000-0000-0000-000000000001';
  done_run constant uuid := 'b1030000-0000-0000-0000-000000000003';
  shift constant integer := -364;
  done_path uuid;
  practice_activity uuid;
  quiz record;
  enrollment record;
  entry_ids uuid[];
  step integer;
begin
  ---------------------------------------------------------------------------
  -- Brukerne: Sara Solheim (deltaker) og Kim Trener 3 (kursleder).
  ---------------------------------------------------------------------------
  insert into auth.users (
    instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
    confirmation_token, recovery_token, email_change_token_new, email_change,
    raw_app_meta_data, raw_user_meta_data, created_at, updated_at
  )
  select '00000000-0000-0000-0000-000000000000'::uuid, u.id, 'authenticated',
    'authenticated', u.email,
    -- Tilfeldig passord: demoen logger inn med /test-login, ikke passord.
    extensions.crypt(gen_random_uuid()::text, extensions.gen_salt('bf')),
    now(), '', '', '', '',
    jsonb_build_object('provider', 'email', 'providers', jsonb_build_array('email')),
    jsonb_build_object('full_name', u.name, 'email_verified', true),
    now(), now()
  from (values
    (sara_user, 'sara.solheim@nivaa.invalid', 'Sara Solheim'),
    (kim_user, 'kim.t3@nivaa.invalid', 'Kim Trener 3')
  ) as u(id, email, name)
  where not exists (select 1 from auth.users where id = u.id);

  insert into auth.identities (
    id, user_id, identity_data, provider, provider_id, created_at, updated_at
  )
  select u.identity_id, u.id,
    jsonb_build_object('sub', u.id, 'email', u.email,
      'email_verified', true, 'phone_verified', false),
    'email', u.id::text, now(), now()
  from (values
    ('e0000000-0000-0000-0000-000000000042'::uuid, sara_user, 'sara.solheim@nivaa.invalid'),
    ('e0000000-0000-0000-0000-000000000043'::uuid, kim_user, 'kim.t3@nivaa.invalid')
  ) as u(identity_id, id, email)
  where not exists (select 1 from auth.identities where id = u.identity_id);

  insert into public.profiles (id, display_name, normalized_email, club_name, birth_year)
  values
    (sara_id, 'Sara Solheim', 'sara.solheim@nivaa.invalid', 'Asker GK', 1993),
    (kim_id, 'Kim Trener 3', 'kim.t3@nivaa.invalid', 'Bærum GK', 1975)
  on conflict (id) do nothing;

  insert into public.user_accounts (user_id, profile_id, normalized_email)
  values
    (sara_user, sara_id, 'sara.solheim@nivaa.invalid'),
    (kim_user, kim_id, 'kim.t3@nivaa.invalid')
  on conflict (user_id) do nothing;

  ---------------------------------------------------------------------------
  -- Kullet og samlingene (samme plan som 2026–2027, ett år tidligere).
  ---------------------------------------------------------------------------
  insert into public.course_runs (
    id, template_id, title, start_year, starts_on, ends_on, status
  )
  select done_run, template_id, 'Trener 3 · 2025–2026', 2025,
    starts_on + shift, ends_on + shift, 'active'
  from public.course_runs
  where id = source_run
  on conflict (id) do nothing;

  insert into public.course_sessions (
    id, course_run_id, title, starts_at, ends_at, location_text, sort_order,
    session_type, is_required
  )
  select
    ('f1030000-0000-0000-0000-0000000000' || lpad((20 + sort_order)::text, 2, '0'))::uuid,
    done_run, title, starts_at + make_interval(days => shift),
    ends_at + make_interval(days => shift), location_text, sort_order,
    session_type, is_required
  from public.course_sessions
  where course_run_id = source_run
  on conflict (id) do nothing;

  ---------------------------------------------------------------------------
  -- Læringsløpet: kopieres som administrator og publiseres.
  ---------------------------------------------------------------------------
  select id into done_path from public.learning_paths where course_run_id = done_run;
  if done_path is null then
    perform set_config(
      'request.jwt.claims',
      jsonb_build_object('sub', admin_user, 'role', 'authenticated')::text,
      true
    );
    done_path := public.copy_learning_path(source_run, done_run);
    perform set_config('request.jwt.claims', '', true);
  end if;

  update public.learning_paths
  set status = 'published', published_by = admin_id,
    published_at = '2025-01-15 10:00+01'
  where id = done_path and status = 'draft';

  select id into practice_activity
  from public.activities
  where learning_path_id = done_path and activity_type = 'practice'
  limit 1;

  ---------------------------------------------------------------------------
  -- Roller og påmeldinger: Sara og 14 oppdiktede deltakere (andre enn dem
  -- som er påmeldt før-start-kullet).
  ---------------------------------------------------------------------------
  insert into public.role_assignments (profile_id, role, course_run_id, granted_by)
  select kim_id, 'course_lead', done_run, admin_id
  where not exists (
    select 1 from public.role_assignments
    where profile_id = kim_id and role = 'course_lead'
      and course_run_id = done_run and revoked_at is null
  );

  insert into public.enrollments (course_run_id, profile_id, status)
  select done_run, chosen.profile_id, 'active'
  from (
    select sara_id as profile_id
    union all
    (
      select e.profile_id
      from public.enrollments as e
      where e.course_run_id = t2_run
        and e.status = 'active'
        and e.profile_id::text not like 'c0000000-%'
      order by e.profile_id
      offset 14
      limit 14
    )
  ) as chosen
  on conflict (course_run_id, profile_id) do nothing;

  insert into public.role_assignments (profile_id, role, course_run_id, granted_by)
  select e.profile_id, 'student', done_run, admin_id
  from public.enrollments as e
  where e.course_run_id = done_run
    and not exists (
      select 1 from public.role_assignments as r
      where r.profile_id = e.profile_id and r.role = 'student'
        and r.course_run_id = done_run and r.revoked_at is null
    );

  ---------------------------------------------------------------------------
  -- Alt gjort, for hver deltaker. Hoppes over for en deltaker som alt er
  -- fullført, så fila kan kjøres på nytt.
  ---------------------------------------------------------------------------
  for enrollment in
    select e.id, e.profile_id
    from public.enrollments as e
    where e.course_run_id = done_run and e.status <> 'completed'
  loop
    -- Fullt oppmøte på alle samlinger.
    insert into public.attendance_records (
      enrollment_id, course_run_id, session_id, planned_minutes,
      present_minutes, reason, recorded_by, recorded_at, updated_at
    )
    select enrollment.id, done_run, session.id, 420, 420,
      'Fiktivt oppmøte for demonstrasjon', kim_id,
      session.ends_at, session.ends_at
    from public.course_sessions as session
    where session.course_run_id = done_run
      and session.session_type = 'regular'
      and session.is_required
    on conflict do nothing;

    -- Praksis: 92 timer (12 av dem planlegging), fordelt på kravene.
    if not exists (
      select 1 from public.practice_entries where enrollment_id = enrollment.id
    ) then
      insert into public.practice_supervisors (enrollment_id, full_name, role_title, club_name, email)
      values (enrollment.id, 'Anne Veileder', 'PGA-hovedtrener', 'Asker GK', 'anne.veileder@nivaa.invalid')
      on conflict (enrollment_id) do nothing;

      insert into public.practice_elective_choices (enrollment_id, requirement_id, chosen_by, chosen_at)
      select enrollment.id, requirement.id, enrollment.profile_id, '2025-03-01 10:00+01'
      from public.practice_requirements as requirement
      where requirement.activity_id = practice_activity
        and requirement.kind = 'elective'
      order by requirement.sort_order
      limit 3
      on conflict do nothing;

      for step in 0..22 loop
        insert into public.practice_entries (
          enrollment_id, course_run_id, learning_path_id, activity_id,
          occurred_on, minutes, category, description, idempotency_key,
          created_by, created_at, requirement_id, target_group
        )
        select enrollment.id, done_run, done_path, practice_activity,
          date '2025-03-08' + step * 14,
          240,
          (case when step % 8 = 7 then 'planning' else 'delivery' end)::public.practice_category,
          case when step % 8 = 7 then 'Planlegging og evaluering av treningsperioden'
            else 'Trening med prestasjonsgruppa' end,
          gen_random_uuid(), enrollment.profile_id,
          (date '2025-03-08' + step * 14) + time '20:00',
          requirement.id,
          'Prestasjonsgruppe'
        from (
          select r.id, row_number() over (order by r.sort_order) - 1 as position
          from public.practice_requirements as r
          left join public.practice_elective_choices as c
            on c.requirement_id = r.id and c.enrollment_id = enrollment.id
          where r.activity_id = practice_activity
            and (r.kind = 'mandatory' or c.requirement_id is not null)
        ) as requirement
        -- Annenhver økt på praksiskravet (minst 45 t), resten fordelt på de
        -- andre kravene.
        where requirement.position =
          case when step % 2 = 0 then 0 else 1 + (step / 2) % 6 end;
      end loop;

      -- Hvert arbeidskrav levert og godkjent av kurslæreren.
      insert into public.practice_requirement_events (
        enrollment_id, requirement_id, status, note, actor_profile_id, occurred_at
      )
      select enrollment.id, r.id, event.status::public.practice_requirement_status,
        event.note, event.actor, event.at + (r.sort_order || ' days')::interval
      from public.practice_requirements as r
      left join public.practice_elective_choices as c
        on c.requirement_id = r.id and c.enrollment_id = enrollment.id
      cross join (values
        ('submitted', 'Levert med dokumentasjon fra veileder.', enrollment.profile_id, timestamptz '2026-01-10 20:00+01'),
        ('approved', null, kim_id, timestamptz '2026-01-20 09:00+01')
      ) as event(status, note, actor, at)
      where r.activity_id = practice_activity
        and (r.kind = 'mandatory' or c.requirement_id is not null);

      select array_agg(id order by occurred_on) into entry_ids
      from public.practice_entries where enrollment_id = enrollment.id;

      -- Veilederen har bekreftet loggen og observert en økt.
      with link as (
        insert into public.practice_supervisor_links (
          enrollment_id, activity_id, token_hash, supervisor_name,
          supervisor_email, created_by, created_at, expires_at
        )
        values (
          enrollment.id, practice_activity,
          md5('demo-veileder-a:' || enrollment.id) || md5('demo-veileder-b:' || enrollment.id),
          'Anne Veileder', 'anne.veileder@nivaa.invalid', enrollment.profile_id,
          '2026-02-01 20:00+01', '2026-03-01 20:00+01'
        )
        returning id
      )
      insert into public.practice_supervisor_confirmations (
        link_id, enrollment_id, activity_id, supervisor_name, log_confirmed,
        session_observed, observed_entry_id, comment, confirmed_entry_count,
        confirmed_minutes, confirmed_at
      )
      select link.id, enrollment.id, practice_activity, 'Anne Veileder', true,
        true, entry_ids[1], 'Loggen stemmer. Observerte en god økt.',
        cardinality(entry_ids), cardinality(entry_ids) * 240,
        '2026-02-03 18:00+01'
      from link;

      begin
        insert into public.practice_submissions (
          enrollment_id, course_run_id, learning_path_id, activity_id,
          version_number, status, included_entry_ids, total_minutes,
          planning_minutes, delivery_minutes, approval_mode, submitted_by,
          submitted_at, updated_at
        )
        select enrollment.id, done_run, done_path, practice_activity, 1,
          'approved_manual', entry_ids, sum(minutes),
          sum(minutes) filter (where category = 'planning'),
          sum(minutes) filter (where category = 'delivery'),
          'manual_review', enrollment.profile_id,
          '2026-02-01 20:00+01', '2026-02-05 09:00+01'
        from public.practice_entries
        where enrollment_id = enrollment.id;
      exception when others then
        -- Innsendingen er pynt; praksisen telles som fullført uansett.
        raise notice 'Praksisinnsending hoppet over: %', sqlerrm;
      end;
    end if;

    -- Innleveringer: levert og godkjent.
    insert into public.assignment_submissions (
      enrollment_id, course_run_id, learning_path_id, activity_id, status,
      current_version_number, created_at, updated_at
    )
    select enrollment.id, done_run, done_path, activity.id, 'approved', 1,
      '2025-11-01 20:00+01', '2025-11-10 09:00+01'
    from public.activities as activity
    where activity.learning_path_id = done_path
      and activity.activity_type = 'assignment'
      and not exists (
        select 1 from public.assignment_submissions as s
        where s.enrollment_id = enrollment.id and s.activity_id = activity.id
      );

    insert into public.assignment_submission_versions (
      submission_id, version_number, note, submitted_by, submitted_at
    )
    select s.id, 1, 'Ferdig utført og dokumentert.', enrollment.profile_id,
      '2025-11-01 20:00+01'
    from public.assignment_submissions as s
    where s.enrollment_id = enrollment.id
      and not exists (
        select 1 from public.assignment_submission_versions as v
        where v.submission_id = s.id
      );

    insert into public.assignment_reviews (
      submission_id, submission_version_id, action, scale, result_value,
      comment, reviewed_by, reviewed_at
    )
    select s.id, v.id, 'approve', 'pass_fail', 'approved',
      'Godkjent. Godt arbeid.', kim_id, '2025-11-10 09:00+01'
    from public.assignment_submissions as s
    join public.assignment_submission_versions as v on v.submission_id = s.id
    where s.enrollment_id = enrollment.id
      and not exists (
        select 1 from public.assignment_reviews as r where r.submission_id = s.id
      );

    -- Eksamener registrert som bestått av kurslæreren.
    insert into public.exam_results (
      enrollment_id, course_run_id, learning_path_id, activity_id, passed,
      comment, recorded_by, recorded_at
    )
    select enrollment.id, done_run, done_path, activity.id, true, 'Bestått',
      kim_id, '2026-03-21 15:00+01'
    from public.activities as activity
    join public.modules as module on module.id = activity.module_id
    where activity.learning_path_id = done_path
      and activity.activity_type = 'assignment'
      and module.title = 'Eksamen'
      and not exists (
        select 1 from public.exam_results as er
        where er.enrollment_id = enrollment.id and er.activity_id = activity.id
      );

    -- Kunnskapsprøven: bestått med full pott.
    for quiz in
      select definition.id, definition.activity_id,
        coalesce(array_agg(link.question_version_id) filter (where link.question_version_id is not null), '{}') as questions
      from public.quiz_definitions as definition
      join public.activities as activity on activity.id = definition.activity_id
      left join public.quiz_question_links as link on link.quiz_definition_id = definition.id
      where activity.learning_path_id = done_path
      group by definition.id, definition.activity_id
    loop
      insert into public.quiz_attempts (
        enrollment_id, course_run_id, learning_path_id, activity_id,
        quiz_definition_id, idempotency_key, question_version_ids,
        earned_points, possible_points, percent, passed, started_at,
        submitted_at
      )
      select enrollment.id, done_run, done_path, quiz.activity_id, quiz.id,
        gen_random_uuid(), quiz.questions, greatest(cardinality(quiz.questions), 1),
        greatest(cardinality(quiz.questions), 1), 100, true,
        '2026-02-20 19:00+01', '2026-02-20 19:20+01'
      where not exists (
        select 1 from public.quiz_attempts as a
        where a.enrollment_id = enrollment.id and a.activity_id = quiz.activity_id
      );
    end loop;

    -- Hver aktivitet i læringsløpet fullført, i rekkefølge gjennom året.
    insert into public.activity_completions (
      enrollment_id, course_run_id, learning_path_id, activity_id, source,
      completed_by, completed_at
    )
    select enrollment.id, done_run, done_path, activity.id, 'system',
      enrollment.profile_id,
      timestamptz '2025-02-20 19:00+01'
        + make_interval(days => (row_number() over (
            order by module.sort_order, activity.sort_order))::integer * 30)
    from public.activities as activity
    join public.modules as module on module.id = activity.module_id
    where activity.learning_path_id = done_path
      and not exists (
        select 1 from public.activity_completions as c
        where c.enrollment_id = enrollment.id and c.activity_id = activity.id
      );

    insert into public.university_requirements (
      enrollment_id, course_run_id, completed, note, verified_by, verified_at,
      updated_at
    )
    values (
      enrollment.id, done_run, true,
      'Fiktivt universitetskrav kontrollert for demonstrasjon', admin_id,
      '2026-03-23 10:00+01', '2026-03-23 10:00+01'
    )
    on conflict (enrollment_id) do nothing;

    perform private.refresh_enrollment_progress(enrollment.id, done_path);
    -- Databasens egen regel utsteder diplomet og setter påmeldingen fullført.
    perform private.try_complete_enrollment(enrollment.id);
  end loop;

  -- Diplomene er datert dagen etter siste samling, ikke dagen fila kjøres.
  update public.certificates
  set completed_on = date '2026-03-23'
  where course_run_id = done_run and completed_on <> date '2026-03-23';

  update public.enrollments
  set status_changed_at = '2026-03-23 10:00+01'
  where course_run_id = done_run and status = 'completed';

  -- Kurset er avsluttet.
  update public.course_runs set status = 'closed' where id = done_run;

  ---------------------------------------------------------------------------
  -- Tavla: avslutningsbeskjed.
  ---------------------------------------------------------------------------
  insert into public.course_announcements (
    id, course_run_id, author_profile_id, author_name, title, body, pinned,
    visible_until, created_at
  )
  values (
    'd7a00000-0000-0000-0000-000000000021', done_run, admin_id,
    'Trenerutdanningen', 'Gratulerer med fullført Trener 3',
    'Alle krav er oppfylt, og diplomet ligger klart under Mine diplomer. Takk for et flott år.',
    true, null, '2026-03-23 12:00+01'
  )
  on conflict (id) do nothing;
end;
$$;
