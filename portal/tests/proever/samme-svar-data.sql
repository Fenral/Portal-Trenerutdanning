-- Prøven «samme svar overalt» (mål 1): 189 oppdiktede deltakere.
--
-- Hver deltaker er én kombinasjon av «ikke startet», «underveis» og «ferdig»
-- i delene av læringsløpet: pensum, praksis, eksamen og oppmøte. Trener 1 har
-- ikke eksamen (27 kombinasjoner), Trener 2 og 3 har alle fire (81 hver).
--
-- KUN FOR LOKAL DATABASE. Fila lager brukere med et kjent passord og skal
-- aldri kjøres mot demoen eller produksjon. Krever seed.sql og demodataene i
-- supabase/demo. Trygg å kjøre flere ganger.
--
-- Navnet sier tilstanden: «Prøve T3 P1 X0 E2 O1» er Trener 3 med pensum
-- underveis, praksis ikke startet, eksamen ferdig og oppmøte underveis.

do $$
declare
  admin_user constant uuid := 'd0000000-0000-0000-0000-000000000001';
  admin_id constant uuid := 'c0000000-0000-0000-0000-000000000001';
  teacher_user constant uuid := 'd1990000-0000-0000-0000-00000000aaaa';
  teacher_id constant uuid := 'c1990000-0000-0000-0000-00000000aaaa';
  password constant text := 'Nivaa-demo-2026!';
  privacy constant text := '2027-01-02';

  lvl integer;
  source_run uuid;
  run_id uuid;
  path_id uuid;
  practice_activity uuid;
  required_minutes integer;
  p integer; x integer; e integer; o integer;
  code text;
  v_user uuid;
  v_profile uuid;
  v_enrollment uuid;
  mail text;
  v_name text;
  entry_ids uuid[];
  step integer;
  entry_count integer;
  pensum_total integer;
  exam_total integer;
  session_total integer;
  take integer;
  act record;
  quiz record;
begin
  if current_setting('server_version_num')::int > 0 and exists (
    select 1 from public.profiles where normalized_email like '%@golfforbundet.no'
  ) then
    raise exception 'Denne fila er bare for lokal database.';
  end if;

  -- Kurslæreren som ser alle tre prøvekursene.
  insert into auth.users (
    instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
    confirmation_token, recovery_token, email_change_token_new, email_change,
    raw_app_meta_data, raw_user_meta_data, created_at, updated_at
  )
  select '00000000-0000-0000-0000-000000000000'::uuid, teacher_user,
    'authenticated', 'authenticated', 'prove.laerer@nivaa.invalid',
    extensions.crypt(password, extensions.gen_salt('bf')), now(), '', '', '', '',
    jsonb_build_object('provider', 'email', 'providers', jsonb_build_array('email'),
      'privacy_accepted_version', privacy),
    jsonb_build_object('full_name', 'Prøve Kurslærer', 'email_verified', true),
    now(), now()
  where not exists (select 1 from auth.users where id = teacher_user);
  insert into auth.identities (id, user_id, identity_data, provider, provider_id, created_at, updated_at)
  select 'e1990000-0000-0000-0000-00000000aaaa'::uuid, teacher_user,
    jsonb_build_object('sub', teacher_user, 'email', 'prove.laerer@nivaa.invalid',
      'email_verified', true, 'phone_verified', false),
    'email', teacher_user::text, now(), now()
  where not exists (select 1 from auth.identities where user_id = teacher_user);
  insert into public.profiles (id, display_name, normalized_email, club_name, birth_year)
  values (teacher_id, 'Prøve Kurslærer', 'prove.laerer@nivaa.invalid', 'Oslo GK', 1980)
  on conflict (id) do nothing;
  insert into public.user_accounts (user_id, profile_id, normalized_email)
  values (teacher_user, teacher_id, 'prove.laerer@nivaa.invalid')
  on conflict (user_id) do nothing;

  for lvl in 1..3 loop
    source_run := case lvl
      when 1 then 'b1010000-0000-0000-0000-000000000005'
      when 2 then 'b1020000-0000-0000-0000-000000000001'
      else 'b1030000-0000-0000-0000-000000000001' end::uuid;
    run_id := ('b1990000-0000-0000-0000-00000000000' || lvl)::uuid;

    insert into public.course_runs (id, template_id, title, start_year, starts_on, ends_on, status)
    select run_id, template_id, 'Prøve · Trener ' || lvl, start_year, starts_on, ends_on, 'active'
    from public.course_runs where id = source_run
    on conflict (id) do nothing;

    insert into public.course_sessions (
      id, course_run_id, title, starts_at, ends_at, location_text, sort_order,
      session_type, is_required
    )
    select ('f199000' || lvl || '-0000-0000-0000-0000000000' || lpad(sort_order::text, 2, '0'))::uuid,
      run_id, title, starts_at, ends_at, location_text, sort_order, session_type, is_required
    from public.course_sessions where course_run_id = source_run
    on conflict (id) do nothing;

    select id into path_id from public.learning_paths where course_run_id = run_id;
    if path_id is null then
      perform set_config('request.jwt.claims',
        jsonb_build_object('sub', admin_user, 'role', 'authenticated')::text, true);
      path_id := public.copy_learning_path(source_run, run_id);
      perform set_config('request.jwt.claims', '', true);
    end if;
    update public.learning_paths
    set status = 'published', published_by = admin_id, published_at = '2026-01-15 10:00+01'
    where id = path_id and status = 'draft';

    insert into public.role_assignments (profile_id, role, course_run_id, granted_by)
    select teacher_id, 'course_lead', run_id, admin_id
    where not exists (
      select 1 from public.role_assignments
      where profile_id = teacher_id and course_run_id = run_id and revoked_at is null
    );

    select a.id, d.required_minutes into practice_activity, required_minutes
    from public.activities as a
    join public.practice_definitions as d on d.activity_id = a.id
    where a.learning_path_id = path_id and a.activity_type = 'practice'
    limit 1;

    select count(*) into pensum_total
    from public.activities
    where learning_path_id = path_id and required
      and activity_type in ('lesson', 'quiz', 'knowledge_test');
    select count(*) into exam_total
    from public.activities
    where learning_path_id = path_id and required and activity_type = 'assignment';
    select count(*) into session_total
    from public.course_sessions
    where course_run_id = run_id and session_type = 'regular' and is_required;

    for p in 0..2 loop for x in 0..2 loop for e in 0..2 loop for o in 0..2 loop
      continue when lvl = 1 and e > 0;
      code := p::text || x::text || e::text || o::text;
      v_user := ('d199000' || lvl || '-0000-0000-0000-00000000' || code)::uuid;
      v_profile := ('c199000' || lvl || '-0000-0000-0000-00000000' || code)::uuid;
      mail := 'prove.t' || lvl || '.' || code || '@nivaa.invalid';
      v_name := 'Prøve T' || lvl || ' P' || p || ' X' || x
        || case when lvl = 1 then '' else ' E' || e end || ' O' || o;

      continue when exists (
        select 1 from public.enrollments as en
        where en.course_run_id = run_id and en.profile_id = v_profile
      );

      insert into auth.users (
        instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
        confirmation_token, recovery_token, email_change_token_new, email_change,
        raw_app_meta_data, raw_user_meta_data, created_at, updated_at, last_sign_in_at
      )
      values ('00000000-0000-0000-0000-000000000000'::uuid, v_user,
        'authenticated', 'authenticated', mail,
        extensions.crypt(password, extensions.gen_salt('bf', 4)), now(), '', '', '', '',
        jsonb_build_object('provider', 'email', 'providers', jsonb_build_array('email'),
          'privacy_accepted_version', privacy),
        jsonb_build_object('full_name', v_name, 'email_verified', true),
        now(), now(), now())
      on conflict (id) do nothing;
      insert into auth.identities (id, user_id, identity_data, provider, provider_id, created_at, updated_at)
      select gen_random_uuid(), v_user,
        jsonb_build_object('sub', v_user, 'email', mail,
          'email_verified', true, 'phone_verified', false),
        'email', v_user::text, now(), now()
      where not exists (select 1 from auth.identities as i where i.user_id = v_user);
      insert into public.profiles (id, display_name, normalized_email, club_name, birth_year)
      values (v_profile, v_name, mail, 'Oslo GK', 1990)
      on conflict (id) do nothing;
      insert into public.user_accounts (user_id, profile_id, normalized_email)
      values (v_user, v_profile, mail)
      on conflict (user_id) do nothing;

      insert into public.enrollments (course_run_id, profile_id, status)
      values (run_id, v_profile, 'active')
      returning id into v_enrollment;
      insert into public.role_assignments (profile_id, role, course_run_id, granted_by)
      values (v_profile, 'student', run_id, admin_id);

      -- Oppmøte: underveis = den første samlingen ført, ferdig = alle.
      insert into public.attendance_records (
        enrollment_id, course_run_id, session_id, planned_minutes,
        present_minutes, reason, recorded_by, recorded_at, updated_at
      )
      select v_enrollment, run_id, s.id, 420, 420, 'Oppdiktet for prøven',
        teacher_id, s.ends_at, s.ends_at
      from (
        select cs.*, row_number() over (order by cs.starts_at) as position
        from public.course_sessions as cs
        where cs.course_run_id = run_id and cs.session_type = 'regular' and cs.is_required
      ) as s
      where o = 2 or (o = 1 and s.position = 1);

      -- Praksis: underveis = noen timer ført, ferdig = alt godkjent.
      if x > 0 and practice_activity is not null then
        if x = 2 then
          insert into public.practice_supervisors (enrollment_id, full_name, role_title, club_name, email)
          values (v_enrollment, 'Anne Mentor', 'PGA-hovedtrener', 'Oslo GK', 'anne.mentor@nivaa.invalid')
          on conflict do nothing;
          insert into public.practice_elective_choices (enrollment_id, requirement_id, chosen_by, chosen_at)
          select v_enrollment, r.id, v_profile, '2026-03-01 10:00+01'
          from public.practice_requirements as r
          where r.activity_id = practice_activity and r.kind = 'elective'
          order by r.sort_order
          limit 3
          on conflict do nothing;
        end if;

        entry_count := case when x = 2 then ceil(required_minutes / 240.0)::int + 1 else 3 end;
        for step in 0..entry_count - 1 loop
          insert into public.practice_entries (
        enrollment_id, course_run_id, learning_path_id, activity_id,
            occurred_on, minutes, category, description, idempotency_key,
            created_by, created_at, requirement_id, target_group
          )
          select v_enrollment, run_id, path_id, practice_activity,
            date '2026-03-08' + step * 7, 240,
            (case when step % 8 = 7 then 'planning' else 'delivery' end)::public.practice_category,
            'Trening med juniorgruppa', gen_random_uuid(), v_profile,
            (date '2026-03-08' + step * 7) + time '20:00',
            (select r.id from public.practice_requirements as r
              where r.activity_id = practice_activity and r.kind = 'mandatory'
              order by r.sort_order limit 1),
            'Juniorgruppe';
        end loop;

        if x = 2 then
          insert into public.practice_requirement_events (
        enrollment_id, requirement_id, status, note, actor_profile_id, occurred_at
          )
          select v_enrollment, r.id, event.status::public.practice_requirement_status,
            event.note, event.actor, event.at + (r.sort_order || ' days')::interval
          from public.practice_requirements as r
          left join public.practice_elective_choices as c
            on c.requirement_id = r.id and c.enrollment_id = v_enrollment
          cross join (values
            ('submitted', 'Levert.', v_profile, timestamptz '2026-10-10 20:00+01'),
            ('approved', null, teacher_id, timestamptz '2026-10-20 09:00+01')
          ) as event(status, note, actor, at)
          where r.activity_id = practice_activity
            and (r.kind = 'mandatory' or c.requirement_id is not null);

          select array_agg(id order by occurred_on) into entry_ids
          from public.practice_entries as pe where pe.enrollment_id = v_enrollment;
          begin
            insert into public.practice_submissions (
        enrollment_id, course_run_id, learning_path_id, activity_id,
              version_number, status, included_entry_ids, total_minutes,
              planning_minutes, delivery_minutes, approval_mode, submitted_by,
              submitted_at, updated_at
            )
            select v_enrollment, run_id, path_id, practice_activity, 1,
              'approved_manual', entry_ids, sum(minutes),
              coalesce(sum(minutes) filter (where category = 'planning'), 0),
              coalesce(sum(minutes) filter (where category = 'delivery'), 0),
              'manual_review', v_profile, '2026-11-01 20:00+01', '2026-11-05 09:00+01'
            from public.practice_entries as pe
            where pe.enrollment_id = v_enrollment;
          exception when others then
            raise notice 'Praksisinnsending hoppet over (%): %', v_name, sqlerrm;
          end;
          insert into public.activity_completions (
        enrollment_id, course_run_id, learning_path_id, activity_id, source,
            completed_by, completed_at
          )
          values (v_enrollment, run_id, path_id, practice_activity, 'system',
            v_profile, '2026-11-05 09:00+01')
          on conflict do nothing;
        end if;
      end if;

      -- Eksamen: underveis = den første bestått og den neste levert.
      if e > 0 then
        take := case when e = 2 then exam_total else 1 end;
        for act in
          select a.id, m.title as module_title,
            row_number() over (order by m.sort_order, a.sort_order) as position
          from public.activities as a
          join public.modules as m on m.id = a.module_id
          where a.learning_path_id = path_id and a.required and a.activity_type = 'assignment'
          order by m.sort_order, a.sort_order
        loop
          exit when act.position > take + (case when e = 1 then 1 else 0 end);
          insert into public.assignment_submissions (
        enrollment_id, course_run_id, learning_path_id, activity_id, status,
            current_version_number, created_at, updated_at
          )
          values (v_enrollment, run_id, path_id, act.id,
            (case when act.position <= take then 'approved' else 'submitted' end)::public.assignment_submission_status,
            1, '2026-11-01 20:00+01', '2026-11-10 09:00+01');
          insert into public.assignment_submission_versions (
            submission_id, version_number, note, submitted_by, submitted_at
          )
          select s.id, 1, 'Levert.', v_profile, '2026-11-01 20:00+01'
          from public.assignment_submissions as s
          where s.enrollment_id = v_enrollment and s.activity_id = act.id;
          if act.position <= take then
            insert into public.assignment_reviews (
              submission_id, submission_version_id, action, scale, result_value,
              comment, reviewed_by, reviewed_at
            )
            select s.id, v.id, 'approve', 'pass_fail', 'approved', 'Godkjent.',
              teacher_id, '2026-11-10 09:00+01'
            from public.assignment_submissions as s
            join public.assignment_submission_versions as v on v.submission_id = s.id
            where s.enrollment_id = v_enrollment and s.activity_id = act.id;
            if private.is_exam_module_title(act.module_title) then
              insert into public.exam_results (
        enrollment_id, course_run_id, learning_path_id, activity_id, passed,
                comment, recorded_by, recorded_at
              )
              values (v_enrollment, run_id, path_id, act.id, true, 'Bestått',
                teacher_id, '2026-11-12 15:00+01');
            end if;
            insert into public.activity_completions (
        enrollment_id, course_run_id, learning_path_id, activity_id, source,
              completed_by, completed_at
            )
            values (v_enrollment, run_id, path_id, act.id, 'system', v_profile,
              '2026-11-12 15:00+01')
            on conflict do nothing;
          end if;
        end loop;
      end if;

      -- Pensum: underveis = første halvdel i rekkefølge, ferdig = alt.
      if p > 0 then
        take := case when p = 2 then pensum_total else greatest(1, pensum_total / 2) end;
        for act in
          select a.id, a.activity_type,
            row_number() over (order by m.sort_order, a.sort_order) as position
          from public.activities as a
          join public.modules as m on m.id = a.module_id
          where a.learning_path_id = path_id and a.required
            and a.activity_type in ('lesson', 'quiz', 'knowledge_test')
          order by m.sort_order, a.sort_order
        loop
          -- Kunnskapsprøven har forutsetninger og tas til slutt.
          continue when p = 1 and act.activity_type = 'knowledge_test';
          exit when act.position > take;
          for quiz in
            select d.id,
              coalesce(array_agg(l.question_version_id) filter (where l.question_version_id is not null), '{}') as questions
            from public.quiz_definitions as d
            left join public.quiz_question_links as l on l.quiz_definition_id = d.id
            where d.activity_id = act.id
            group by d.id
          loop
            insert into public.quiz_attempts (
        enrollment_id, course_run_id, learning_path_id, activity_id,
              quiz_definition_id, idempotency_key, question_version_ids,
              earned_points, possible_points, percent, passed, started_at, submitted_at
            )
            values (v_enrollment, run_id, path_id, act.id, quiz.id,
              gen_random_uuid(), quiz.questions, greatest(cardinality(quiz.questions), 1),
              greatest(cardinality(quiz.questions), 1), 100, true,
              '2026-06-20 19:00+01', '2026-06-20 19:20+01');
          end loop;
          insert into public.activity_completions (
        enrollment_id, course_run_id, learning_path_id, activity_id, source,
            completed_by, completed_at
          )
          values (v_enrollment, run_id, path_id, act.id, 'system', v_profile,
            timestamptz '2026-03-01 19:00+01' + make_interval(days => act.position::int * 7))
          on conflict do nothing;
        end loop;
        -- Valgfritt pensum følger med når alt er lest.
        if p = 2 then
          insert into public.activity_completions (
        enrollment_id, course_run_id, learning_path_id, activity_id, source,
            completed_by, completed_at
          )
          select v_enrollment, run_id, path_id, a.id, 'system', v_profile, '2026-10-01 19:00+01'
          from public.activities as a
          where a.learning_path_id = path_id and a.activity_type = 'lesson' and not a.required
          on conflict do nothing;
        end if;
      end if;

      perform private.refresh_enrollment_progress(v_enrollment, path_id);
      perform private.try_complete_enrollment(v_enrollment);
    end loop; end loop; end loop; end loop;
  end loop;
end;
$$;
