-- Rollene etter samtalen med Sivert 29.12.2026.
--
-- 1. Eksamen, bestått og nye frister styres av administrator. Kurslæreren
--    ser resultatet, men registrerer det ikke. Praksis er ikke berørt.
-- 2. En beskjed på tavla fra kurslæreren går også på e-post til deltakerne,
--    med kurslærerens kontaktinfo i teksten.
-- 3. Eksamensoversikten har med alle obligatoriske innleveringer, så
--    administrator kan vurdere dem og alle ser samme antall.

create function private.require_administrator_for_assessment()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- Uten innlogget bruker er det en migrasjon, demodata eller serveren selv.
  if auth.uid() is not null and not private.is_administrator() then
    raise exception using
      errcode = '42501', message = 'ASSESSMENT_REQUIRES_ADMINISTRATOR';
  end if;
  return new;
end;
$$;

revoke all on function private.require_administrator_for_assessment()
  from public, anon, authenticated;

create trigger exam_results_require_administrator
before insert on public.exam_results
for each row execute function private.require_administrator_for_assessment();

create trigger assignment_reviews_require_administrator
before insert on public.assignment_reviews
for each row execute function private.require_administrator_for_assessment();

create trigger assignment_deadline_overrides_require_administrator
before insert on public.assignment_deadline_overrides
for each row execute function private.require_administrator_for_assessment();

-- Kontaktinfoen står i e-posten, som ikke kan besvares. Beskjeder uten
-- kontaktinfo (administrator, endret samling, eldre beskjeder) gir ingen
-- e-post herfra.
alter table public.course_announcements
  add column contact_info text
    constraint course_announcements_contact_info_length
    check (contact_info is null
      or char_length(btrim(contact_info)) between 3 and 200);

create function private.email_announcement()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- Bare en peker til beskjeden: teksten hentes når e-posten sendes, så en
  -- rettet beskjed sendes rettet, og en slettet beskjed sendes ikke.
  perform private.enqueue_participant_email(
    enrollment.id, 'announcement',
    new.id::text || ':' || enrollment.id::text,
    jsonb_build_object(
      'announcementId', new.id,
      'path', '/student/tavle?kurs=' || new.course_run_id::text))
  from public.enrollments as enrollment
  where enrollment.course_run_id = new.course_run_id
    and enrollment.status = 'active';
  return new;
end;
$$;

revoke all on function private.email_announcement()
  from public, anon, authenticated;

create trigger course_announcements_email
after insert on public.course_announcements
for each row when (new.contact_info is not null)
execute function private.email_announcement();

create or replace function public.get_course_exam_overview(target_course_run_id uuid)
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
      -- Obligatoriske innleveringer utenfor eksamenstemaet står sammen med
      -- eksamenene, slik deltakeren ser dem.
      and (private.is_exam_module_title(module.title) or activity.required)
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
