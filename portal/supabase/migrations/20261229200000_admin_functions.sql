-- Funksjonene for administrator (Sivert 29.12.2026).
--
-- 1. Kurslærere står i en liste med hvilke nivåer de kan holde, og velges fra
--    den når et kurs settes opp. Én kurslærer kan stå på flere nivåer, og et
--    kurs kan ha flere kurslærere.
-- 2. Fullføringsrapporten: hva hver deltaker har fullført og mangler.
-- 3. Administrator kan godkjenne og underkjenne pensum og oppmøte. Eksamen og
--    praksis har egne funksjoner fra før.

create table public.instructor_levels (
  profile_id uuid not null references public.profiles(id) on delete cascade,
  level smallint not null
    constraint instructor_levels_level_allowed check (level between 1 and 3),
  added_at timestamptz not null default now(),
  primary key (profile_id, level)
);

comment on table public.instructor_levels is
  'Hvilke nivåer (Trener 1–3) en kurslærer kan holde. Gir ingen tilgang; tilgangen er kursrollen i role_assignments.';

alter table public.instructor_levels enable row level security;
revoke all on table public.instructor_levels from anon, authenticated;
grant select on table public.instructor_levels to authenticated;
grant select on table public.instructor_levels to service_role;

create policy instructor_levels_admin_select
on public.instructor_levels
for select
to authenticated
using ((select private.is_administrator()));

-- Den som får et kurs, står også i lista på det nivået. Lista er da riktig
-- fra første dag, og den vokser av seg selv.
create function private.list_course_instructor()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.instructor_levels (profile_id, level)
  select new.profile_id, template.level
  from public.course_templates as template
  left join public.course_runs as run on run.id = new.course_run_id
  where template.id = coalesce(new.course_template_id, run.template_id)
    and template.level between 1 and 3
  on conflict do nothing;
  return new;
end;
$$;

revoke all on function private.list_course_instructor()
  from public, anon, authenticated;

create trigger role_assignments_list_instructor
after insert on public.role_assignments
for each row when (new.role in ('course_teacher', 'course_lead'))
execute function private.list_course_instructor();

insert into public.instructor_levels (profile_id, level)
select distinct assignment.profile_id, template.level
from public.role_assignments as assignment
left join public.course_runs as run on run.id = assignment.course_run_id
join public.course_templates as template
  on template.id = coalesce(assignment.course_template_id, run.template_id)
where assignment.role in ('course_teacher', 'course_lead')
  and assignment.revoked_at is null
  and template.level between 1 and 3
on conflict do nothing;

create function public.set_instructor_levels(
  target_profile_id uuid,
  target_levels smallint[]
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor_profile_id uuid := private.current_profile_id();
  wanted smallint[] := coalesce(target_levels, '{}');
  previous smallint[];
begin
  if actor_profile_id is null or not private.is_administrator() then
    raise exception using
      errcode = '42501', message = 'INSTRUCTOR_LEVELS_FORBIDDEN';
  end if;
  if exists (
    select 1 from unnest(wanted) as item(level)
    where item.level is null or item.level not between 1 and 3
  ) then
    raise exception using
      errcode = '22023', message = 'INSTRUCTOR_LEVELS_INVALID';
  end if;
  if not exists (
    select 1 from public.profiles
    where id = target_profile_id
      and normalized_email not like '%@anonymisert.invalid'
  ) then
    raise exception using
      errcode = '22023', message = 'INSTRUCTOR_PROFILE_INVALID';
  end if;

  select coalesce(array_agg(level order by level), '{}') into previous
  from public.instructor_levels where profile_id = target_profile_id;

  delete from public.instructor_levels
  where profile_id = target_profile_id and level <> all (wanted);
  insert into public.instructor_levels (profile_id, level)
  select distinct target_profile_id, item.level from unnest(wanted) as item(level)
  on conflict do nothing;

  insert into public.audit_events (
    actor_profile_id, action, entity_type, entity_id, before_data, after_data
  )
  values (
    actor_profile_id, 'instructor.levels_set', 'profile',
    target_profile_id::text,
    jsonb_build_object('levels', previous),
    jsonb_build_object('levels', wanted)
  );
end;
$$;

revoke all on function public.set_instructor_levels(uuid, smallint[])
  from public, anon;
grant execute on function public.set_instructor_levels(uuid, smallint[])
  to authenticated;

-- Alle kurslærerne på et nytt kurs, eller ingen: én transaksjon.
create function public.grant_course_teachers(
  target_course_run_id uuid,
  target_profile_ids uuid[]
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  teacher_id uuid;
begin
  if not private.is_administrator() then
    raise exception using errcode = '42501', message = 'ROLE_GRANT_FORBIDDEN';
  end if;
  foreach teacher_id in array coalesce(target_profile_ids, '{}') loop
    perform public.grant_course_role(
      teacher_id, target_course_run_id, 'course_teacher'
    );
  end loop;
end;
$$;

revoke all on function public.grant_course_teachers(uuid, uuid[])
  from public, anon;
grant execute on function public.grant_course_teachers(uuid, uuid[])
  to authenticated;

-- Grunnlaget for fullføringsrapporten i ett svar, så radgrensen i API-et ikke
-- kan kutte det. Kravene er de samme som fullføringen selv bruker.
create function public.get_completion_matrix(target_course_run_ids uuid[])
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if private.current_profile_id() is null or not private.is_administrator() then
    raise exception using
      errcode = '42501', message = 'COMPLETION_MATRIX_FORBIDDEN';
  end if;

  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'courseRunId', run.id,
      'activities', coalesce((
        select jsonb_agg(jsonb_build_object(
          'id', activity.id,
          'title', activity.title,
          'type', activity.activity_type,
          'moduleTitle', module.title
        ) order by module.sort_order, activity.sort_order, activity.id)
        from public.activities as activity
        join public.modules as module on module.id = activity.module_id
        join public.learning_paths as path on path.id = activity.learning_path_id
        where path.course_run_id = run.id
          and path.status = 'published'
          and activity.required
      ), '[]'::jsonb),
      'participants', coalesce((
        select jsonb_agg(jsonb_build_object(
          'enrollmentId', enrollment.id,
          'name', profile.display_name,
          'email', profile.normalized_email,
          'club', profile.club_name,
          'complete', coalesce((evaluation.result ->> 'complete')::boolean, false),
          'attendanceMet',
            not coalesce(evaluation.result -> 'missing' ? 'attendance', true),
          'attendancePercentage',
            -- Rundet ned, som i portalen ellers: 79,9 % er ikke 80 %.
            coalesce(floor((evaluation.result ->> 'attendanceRawRatio')::numeric * 100)::integer, 0),
          'completed', coalesce((
            select jsonb_agg(completion.activity_id)
            from public.activity_completions as completion
            join public.activity_completion_states as state
              on state.completion_id = completion.id and state.is_active
            where completion.enrollment_id = enrollment.id
          ), '[]'::jsonb)
        ) order by profile.display_name, enrollment.id)
        from public.enrollments as enrollment
        join public.profiles as profile on profile.id = enrollment.profile_id
        cross join lateral (
          select private.course_completion_evaluation(enrollment.id) as result
        ) as evaluation
        where enrollment.course_run_id = run.id
          and enrollment.status <> 'withdrawn'
      ), '[]'::jsonb)
    ))
    from public.course_runs as run
    where run.id = any (target_course_run_ids)
  ), '[]'::jsonb);
end;
$$;

revoke all on function public.get_completion_matrix(uuid[]) from public, anon;
grant execute on function public.get_completion_matrix(uuid[]) to authenticated;

-- Gjør en underkjent fullføring gjeldende igjen.
create function private.reactivate_completion(
  target_enrollment_id uuid,
  target_activity_id uuid,
  target_actor_profile_id uuid
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  target_path_id uuid;
begin
  update public.activity_completion_states as state
  set is_active = true, updated_by = target_actor_profile_id, reason = null,
      updated_at = now()
  from public.activity_completions as completion
  where completion.id = state.completion_id
    and completion.enrollment_id = target_enrollment_id
    and completion.activity_id = target_activity_id
    and not state.is_active
  returning completion.learning_path_id into target_path_id;

  if target_path_id is not null then
    perform private.refresh_enrollment_progress(
      target_enrollment_id, target_path_id
    );
  end if;
end;
$$;

revoke all on function private.reactivate_completion(uuid, uuid, uuid)
  from public, anon, authenticated;

create function public.set_pensum_approval(
  target_enrollment_id uuid,
  target_activity_ids uuid[],
  target_approved boolean,
  target_reason text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor_profile_id uuid := private.current_profile_id();
  enrollment_record public.enrollments%rowtype;
  clean_reason text := nullif(btrim(coalesce(target_reason, '')), '');
  wanted uuid[];
  target_path_id uuid;
  changed integer;
begin
  if actor_profile_id is null or not private.is_administrator() then
    raise exception using
      errcode = '42501', message = 'PENSUM_APPROVAL_FORBIDDEN';
  end if;
  if not target_approved
    and (clean_reason is null or char_length(clean_reason) < 3)
  then
    raise exception using
      errcode = '22023', message = 'PENSUM_APPROVAL_REASON_REQUIRED';
  end if;

  select * into enrollment_record from public.enrollments
  where id = target_enrollment_id for update;
  if enrollment_record.id is null or enrollment_record.status = 'withdrawn' then
    raise exception using
      errcode = '22023', message = 'PENSUM_APPROVAL_NOT_ENROLLED';
  end if;

  select array_agg(activity.id), min(path.id::text)::uuid
  into wanted, target_path_id
  from public.activities as activity
  join public.learning_paths as path on path.id = activity.learning_path_id
  where activity.id = any (target_activity_ids)
    and path.course_run_id = enrollment_record.course_run_id
    and path.status = 'published'
    and activity.activity_type in ('lesson', 'quiz', 'knowledge_test');
  if wanted is null
    or cardinality(wanted) <> (
      select count(distinct item.id) from unnest(target_activity_ids) as item(id)
    )
  then
    raise exception using
      errcode = '22023', message = 'PENSUM_APPROVAL_NOT_PENSUM';
  end if;

  update public.activity_completion_states as state
  set is_active = target_approved,
      updated_by = actor_profile_id,
      reason = case when target_approved then null else clean_reason end,
      updated_at = now()
  from public.activity_completions as completion
  where completion.id = state.completion_id
    and completion.enrollment_id = target_enrollment_id
    and completion.activity_id = any (wanted)
    and state.is_active <> target_approved;
  get diagnostics changed = row_count;

  if target_approved then
    insert into public.activity_completions (
      enrollment_id, course_run_id, learning_path_id, activity_id,
      content_item_id, content_revision_id, source, completed_by
    )
    select
      target_enrollment_id, enrollment_record.course_run_id,
      activity.learning_path_id, activity.id,
      binding.content_item_id, binding.content_revision_id,
      'teacher', actor_profile_id
    from public.activities as activity
    left join public.course_content_bindings as binding
      on binding.course_run_id = enrollment_record.course_run_id
      and binding.content_item_id = activity.content_item_id
    where activity.id = any (wanted)
    on conflict (enrollment_id, activity_id) do nothing;
  end if;

  if changed > 0 then
    perform private.refresh_enrollment_progress(
      target_enrollment_id, target_path_id
    );
  end if;

  insert into public.audit_events (
    actor_profile_id, action, entity_type, entity_id, reason, after_data
  )
  values (
    actor_profile_id,
    case when target_approved then 'pensum.approved' else 'pensum.rejected' end,
    'enrollment', target_enrollment_id::text, clean_reason,
    jsonb_build_object('activityIds', to_jsonb(wanted))
  );
end;
$$;

revoke all on function
  public.set_pensum_approval(uuid, uuid[], boolean, text) from public, anon;
grant execute on function
  public.set_pensum_approval(uuid, uuid[], boolean, text) to authenticated;

-- Motstykket til set_attendance_completion_override.
create function public.clear_attendance_completion_override(
  target_enrollment_id uuid
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor_profile_id uuid := private.current_profile_id();
  removed public.completion_overrides%rowtype;
begin
  if actor_profile_id is null or not private.is_administrator() then
    raise exception using
      errcode = '42501', message = 'COMPLETION_OVERRIDE_ADMIN_ONLY';
  end if;

  delete from public.completion_overrides
  where enrollment_id = target_enrollment_id and gate_code = 'attendance'
  returning * into removed;
  if removed.id is null then return; end if;

  insert into public.audit_events (
    actor_profile_id, action, entity_type, entity_id, before_data
  )
  values (
    actor_profile_id, 'completion.attendance_override_removed',
    'completion_override', removed.id::text,
    jsonb_build_object(
      'enrollmentId', target_enrollment_id, 'reason', removed.reason)
  );
end;
$$;

revoke all on function public.clear_attendance_completion_override(uuid)
  from public, anon;
grant execute on function public.clear_attendance_completion_override(uuid)
  to authenticated;

-- En underkjent modul kan tas på nytt av deltakeren. Uten dette ble den gamle
-- fullføringen funnet igjen og forble underkjent.
create function private.reactivate_after_quiz()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.reactivate_completion(
    new.enrollment_id, new.activity_id,
    (select profile_id from public.enrollments where id = new.enrollment_id)
  );
  return new;
end;
$$;

revoke all on function private.reactivate_after_quiz()
  from public, anon, authenticated;

create trigger quiz_attempts_reactivate_completion
after insert on public.quiz_attempts
for each row when (new.passed)
execute function private.reactivate_after_quiz();

create or replace function public.record_activity_completion(target_enrollment_id uuid, target_activity_id uuid, target_content_revision_id uuid DEFAULT NULL::uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor_profile_id uuid;
  enrollment_record public.enrollments%rowtype;
  activity_record public.activities%rowtype;
  path_record public.learning_paths%rowtype;
  bound_revision_id uuid;
  completion_id uuid;
begin
  actor_profile_id := private.current_profile_id();

  select enrollment.*
  into enrollment_record
  from public.enrollments as enrollment
  where enrollment.id = target_enrollment_id
  for share;

  if actor_profile_id is null
    or enrollment_record.id is null
    or enrollment_record.profile_id <> actor_profile_id
    or enrollment_record.status <> 'active'
  then
    raise exception using
      errcode = '42501',
      message = 'ACTIVITY_COMPLETION_FORBIDDEN';
  end if;

  select activity.*
  into activity_record
  from public.activities as activity
  where activity.id = target_activity_id;

  select path.*
  into path_record
  from public.learning_paths as path
  where path.id = activity_record.learning_path_id;

  if activity_record.id is null
    or path_record.status <> 'published'
    or path_record.course_run_id <> enrollment_record.course_run_id
  then
    raise exception using
      errcode = '42501',
      message = 'ACTIVITY_COMPLETION_FORBIDDEN';
  end if;

  if activity_record.completion_mode not in ('manual', 'reach_end') then
    raise exception using
      errcode = '42501',
      message = 'ACTIVITY_REQUIRES_VERIFIED_COMPLETION';
  end if;

  select completion.id
  into completion_id
  from public.activity_completions as completion
  where completion.enrollment_id = target_enrollment_id
    and completion.activity_id = target_activity_id;

  if completion_id is not null then
    -- Underkjent av administrator: deltakeren har gått gjennom stoffet på nytt.
    perform private.reactivate_completion(
      target_enrollment_id, target_activity_id, actor_profile_id
    );
    return completion_id;
  end if;

  if exists (
    select 1
    from public.activity_prerequisites as prerequisite
    where prerequisite.activity_id = target_activity_id
      and not exists (
        select 1
        from public.activity_completions as completion
        where completion.enrollment_id = target_enrollment_id
          and completion.activity_id = prerequisite.prerequisite_activity_id
      )
  ) then
    raise exception using
      errcode = '55000',
      message = 'ACTIVITY_PREREQUISITES_MISSING';
  end if;

  if activity_record.content_item_id is null then
    if target_content_revision_id is not null then
      raise exception using
        errcode = '22023',
        message = 'ACTIVITY_CONTENT_REVISION_UNEXPECTED';
    end if;
  else
    select binding.content_revision_id
    into bound_revision_id
    from public.course_content_bindings as binding
    where binding.course_run_id = enrollment_record.course_run_id
      and binding.content_item_id = activity_record.content_item_id;

    if bound_revision_id is null
      or bound_revision_id is distinct from target_content_revision_id
    then
      raise exception using
        errcode = '22023',
        message = 'ACTIVITY_BOUND_CONTENT_REVISION_REQUIRED';
    end if;
  end if;

  insert into public.activity_completions (
    enrollment_id,
    course_run_id,
    learning_path_id,
    activity_id,
    content_item_id,
    content_revision_id,
    source,
    completed_by
  )
  values (
    target_enrollment_id,
    enrollment_record.course_run_id,
    activity_record.learning_path_id,
    target_activity_id,
    activity_record.content_item_id,
    target_content_revision_id,
    'student',
    actor_profile_id
  )
  on conflict (enrollment_id, activity_id) do nothing
  returning id into completion_id;

  if completion_id is null then
    select completion.id
    into completion_id
    from public.activity_completions as completion
    where completion.enrollment_id = target_enrollment_id
      and completion.activity_id = target_activity_id;
  else
    insert into public.audit_events (
      actor_profile_id,
      action,
      entity_type,
      entity_id,
      after_data
    )
    values (
      actor_profile_id,
      'activity.completed',
      'activity_completion',
      completion_id::text,
      jsonb_build_object(
        'enrollmentId', target_enrollment_id,
        'activityId', target_activity_id,
        'contentRevisionId', target_content_revision_id
      )
    );
  end if;

  return completion_id;
end;
$$;
