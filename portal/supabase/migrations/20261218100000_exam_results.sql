-- Eksamen: godkjent / ikke godkjent hos kurslærer (Trener 2 og 3).
--
-- Sivert 2026-12-18: «Alle eksamener på Trener 2 og 3 (samt praksis) skal ha
-- en godkjent/ikke godkjent hos kurslærere.» Eksamenene er innleveringer i et
-- tema som heter «Eksamen». De som har innlevering vurderes som før, med
-- review_assignment_submission. Noen eksamener har ingen innlevering (DAT
-- gjennomføres på samling); for dem registrerer kurslæreren resultatet her.
--
--   * exam_results er en logg: hver registrering er en ny rad, siste rad
--     gjelder. Ikke godkjent krever en begrunnelse.
--   * Godkjent gir hake (activity_completions, kilde «teacher»). Ikke godkjent
--     etter godkjent tar haken bort igjen (completion settes inaktiv).
--   * Forsøk telles ikke (Sivert 2026-12-18).
--   * get_course_exam_overview gir kurslæreren eksamenene og praksisen for
--     hele kullet i ett kall.

create function private.is_exam_module_title(title text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select btrim(title) ~* '^eksamen(er)?([^[:alnum:]]|$)';
$$;

create table public.exam_results (
  id bigint generated always as identity primary key,
  enrollment_id uuid not null,
  course_run_id uuid not null,
  learning_path_id uuid not null,
  activity_id uuid not null,
  passed boolean not null,
  comment text
    constraint exam_results_comment_length
    check (comment is null or char_length(comment) <= 2000),
  recorded_by uuid not null references public.profiles(id) on delete restrict,
  recorded_at timestamptz not null default now(),
  constraint exam_results_comment_when_failed
    check (passed or char_length(btrim(coalesce(comment, ''))) >= 3),
  constraint exam_results_enrollment_course_fk
    foreign key (enrollment_id, course_run_id)
    references public.enrollments (id, course_run_id)
    on delete restrict,
  constraint exam_results_path_course_fk
    foreign key (learning_path_id, course_run_id)
    references public.learning_paths (id, course_run_id)
    on delete restrict,
  constraint exam_results_activity_path_fk
    foreign key (activity_id, learning_path_id)
    references public.activities (id, learning_path_id)
    on delete restrict
);

create index exam_results_lookup_idx
  on public.exam_results (enrollment_id, activity_id, recorded_at desc, id desc);
create index exam_results_course_idx
  on public.exam_results (course_run_id);

create function private.reject_exam_result_mutation()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  raise exception using
    errcode = '55000',
    message = 'EXAM_RESULT_IMMUTABLE';
end;
$$;

create trigger exam_results_reject_mutation
before update or delete on public.exam_results
for each row execute function private.reject_exam_result_mutation();

alter table public.exam_results enable row level security;
revoke all on table public.exam_results from anon, authenticated;
revoke all on sequence public.exam_results_id_seq from anon, authenticated;
grant select on table public.exam_results to authenticated;

-- Deltakeren ser egne resultater; kursstab og administrator ser kullet.
create policy exam_results_scoped_select
on public.exam_results
for select
to authenticated
using (
  (select private.is_administrator())
  or private.has_course_role(
    course_run_id,
    array['course_teacher', 'course_lead']::public.portal_role[]
  )
  or exists (
    select 1
    from public.enrollments as enrollment
    where enrollment.id = exam_results.enrollment_id
      and enrollment.profile_id = (select private.current_profile_id())
  )
);

create function public.record_exam_result(
  target_enrollment_id uuid,
  target_activity_id uuid,
  target_passed boolean,
  target_comment text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor_profile_id uuid;
  enrollment_record public.enrollments%rowtype;
  activity_record public.activities%rowtype;
  module_title text;
  path_course_run_id uuid;
  path_status text;
  result_id bigint;
  completion_id uuid;
  clean_comment text := nullif(btrim(coalesce(target_comment, '')), '');
begin
  actor_profile_id := private.current_profile_id();

  select enrollment.*
  into enrollment_record
  from public.enrollments as enrollment
  where enrollment.id = target_enrollment_id;

  select activity.*
  into activity_record
  from public.activities as activity
  where activity.id = target_activity_id;

  select module.title, path.course_run_id, path.status::text
  into module_title, path_course_run_id, path_status
  from public.modules as module
  join public.learning_paths as path on path.id = module.learning_path_id
  where module.id = activity_record.module_id;

  if actor_profile_id is null
    or enrollment_record.id is null
    or activity_record.id is null
    or not (
      private.is_administrator()
      or private.has_course_role(
        enrollment_record.course_run_id,
        array['course_teacher', 'course_lead']::public.portal_role[]
      )
    )
  then
    raise exception using
      errcode = '42501',
      message = 'EXAM_RESULT_FORBIDDEN';
  end if;

  if path_course_run_id is distinct from enrollment_record.course_run_id
    or path_status <> 'published'
    or activity_record.activity_type <> 'assignment'
    or not private.is_exam_module_title(module_title)
  then
    raise exception using
      errcode = '22023',
      message = 'EXAM_RESULT_NOT_AN_EXAM';
  end if;

  if not target_passed and (clean_comment is null or char_length(clean_comment) < 3) then
    raise exception using
      errcode = '22023',
      message = 'EXAM_RESULT_COMMENT_REQUIRED';
  end if;

  insert into public.exam_results (
    enrollment_id,
    course_run_id,
    learning_path_id,
    activity_id,
    passed,
    comment,
    recorded_by
  )
  values (
    enrollment_record.id,
    enrollment_record.course_run_id,
    activity_record.learning_path_id,
    activity_record.id,
    target_passed,
    clean_comment,
    actor_profile_id
  )
  returning id into result_id;

  select completion.id
  into completion_id
  from public.activity_completions as completion
  where completion.enrollment_id = enrollment_record.id
    and completion.activity_id = activity_record.id;

  if target_passed then
    if completion_id is null then
      insert into public.activity_completions (
        enrollment_id,
        course_run_id,
        learning_path_id,
        activity_id,
        source,
        completed_by
      )
      values (
        enrollment_record.id,
        enrollment_record.course_run_id,
        activity_record.learning_path_id,
        activity_record.id,
        'teacher',
        actor_profile_id
      );
    else
      update public.activity_completion_states
      set is_active = true, updated_by = actor_profile_id, reason = null,
          updated_at = now()
      where activity_completion_states.completion_id = completion_id;
    end if;
  elsif completion_id is not null then
    update public.activity_completion_states
    set is_active = false, updated_by = actor_profile_id,
        reason = clean_comment, updated_at = now()
    where activity_completion_states.completion_id = completion_id;
  end if;

  perform private.refresh_enrollment_progress(
    enrollment_record.id,
    activity_record.learning_path_id
  );

  insert into public.audit_events (
    actor_profile_id,
    action,
    entity_type,
    entity_id,
    reason,
    after_data
  )
  values (
    actor_profile_id,
    case when target_passed then 'exam.passed' else 'exam.failed' end,
    'exam_result',
    result_id::text,
    clean_comment,
    jsonb_build_object(
      'enrollmentId', enrollment_record.id,
      'activityId', activity_record.id
    )
  );

  return jsonb_build_object('id', result_id, 'passed', target_passed);
end;
$$;

-- Eksamenene og praksisen for hele kullet, for kurslærerens oversikt.
create function public.get_course_exam_overview(target_course_run_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  result jsonb;
begin
  if private.current_profile_id() is null
    or not (
      private.is_administrator()
      or private.has_course_role(
        target_course_run_id,
        array['course_teacher', 'course_lead']::public.portal_role[]
      )
    )
  then
    raise exception using
      errcode = '42501',
      message = 'EXAM_OVERVIEW_FORBIDDEN';
  end if;

  with path as (
    select learning_path.id
    from public.learning_paths as learning_path
    where learning_path.course_run_id = target_course_run_id
      and learning_path.status = 'published'
  ),
  exams as (
    select activity.id, activity.title, module.sort_order as module_sort,
      activity.sort_order
    from public.activities as activity
    join public.modules as module on module.id = activity.module_id
    where activity.learning_path_id in (select id from path)
      and activity.activity_type = 'assignment'
      and private.is_exam_module_title(module.title)
  ),
  practice as (
    select activity.id, activity.title
    from public.activities as activity
    where activity.learning_path_id in (select id from path)
      and activity.activity_type = 'practice'
      and activity.required
    order by activity.sort_order
    limit 1
  ),
  students as (
    select enrollment.id as enrollment_id, profile.display_name
    from public.enrollments as enrollment
    join public.profiles as profile on profile.id = enrollment.profile_id
    where enrollment.course_run_id = target_course_run_id
      and enrollment.status in ('active', 'completed')
  )
  select jsonb_build_object(
    'exams', coalesce((
      select jsonb_agg(jsonb_build_object('id', exams.id, 'title', exams.title)
        order by exams.module_sort, exams.sort_order)
      from exams
    ), '[]'::jsonb),
    'practice', (
      select jsonb_build_object('id', practice.id, 'title', practice.title)
      from practice
    ),
    'students', coalesce((
      select jsonb_agg(jsonb_build_object(
        'enrollmentId', students.enrollment_id,
        'name', students.display_name,
        'practice', (
          select jsonb_build_object(
            'completed', exists (
              select 1
              from public.activity_completions as completion
              join public.activity_completion_states as completion_state
                on completion_state.completion_id = completion.id
                and completion_state.is_active
              where completion.enrollment_id = students.enrollment_id
                and completion.activity_id = practice.id
            ),
            'status', (
              select submission.status::text
              from public.practice_submissions as submission
              where submission.enrollment_id = students.enrollment_id
                and submission.activity_id = practice.id
              order by submission.version_number desc
              limit 1
            )
          )
          from practice
        ),
        'exams', coalesce((
          select jsonb_agg(jsonb_build_object(
            'activityId', exams.id,
            'completed', exists (
              select 1
              from public.activity_completions as completion
              join public.activity_completion_states as completion_state
                on completion_state.completion_id = completion.id
                and completion_state.is_active
              where completion.enrollment_id = students.enrollment_id
                and completion.activity_id = exams.id
            ),
            'submissionId', submission.id,
            'submissionStatus', submission.status::text,
            'result', (
              select jsonb_build_object(
                'passed', exam_result.passed,
                'comment', exam_result.comment,
                'recordedAt', exam_result.recorded_at
              )
              from public.exam_results as exam_result
              where exam_result.enrollment_id = students.enrollment_id
                and exam_result.activity_id = exams.id
              order by exam_result.recorded_at desc, exam_result.id desc
              limit 1
            )
          ) order by exams.module_sort, exams.sort_order)
          from exams
          left join public.assignment_submissions as submission
            on submission.enrollment_id = students.enrollment_id
            and submission.activity_id = exams.id
        ), '[]'::jsonb)
      ) order by students.display_name)
      from students
    ), '[]'::jsonb)
  )
  into result;

  return result;
end;
$$;

revoke all on function private.is_exam_module_title(text) from public, anon;
grant execute on function private.is_exam_module_title(text) to authenticated;
revoke all on function private.reject_exam_result_mutation() from public, anon, authenticated;
revoke all on function public.record_exam_result(uuid, uuid, boolean, text) from public, anon;
grant execute on function public.record_exam_result(uuid, uuid, boolean, text) to authenticated;
revoke all on function public.get_course_exam_overview(uuid) from public, anon;
grant execute on function public.get_course_exam_overview(uuid) to authenticated;
