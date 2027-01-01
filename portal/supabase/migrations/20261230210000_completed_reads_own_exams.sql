-- Mål 1: den som har fullført kurset, skal fortsatt kunne lese sine egne
-- eksamener og laste ned det hun leverte. Før slapp bare aktive påmeldinger
-- gjennom, så en fullført deltaker fikk «Du har ikke tilgang til dette kurset»
-- på sin egen eksamen. Innlevering er fortsatt sperret for fullførte
-- (submit_assignment_version krever aktiv påmelding).
--
-- Det samme gjelder kontrollspørsmål og kunnskapsprøve: den fullførte kan åpne
-- dem fra Læringsløp, men ikke svare på nytt (submit_quiz_attempt er uendret).

create or replace function public.get_assignment_for_student(target_activity_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  actor_profile_id uuid;
  enrollment_record public.enrollments%rowtype;
  activity_record public.activities%rowtype;
  definition_record public.assignment_definitions%rowtype;
  submission_record public.assignment_submissions%rowtype;
  effective_deadline timestamptz;
begin
  actor_profile_id := private.current_profile_id();

  select activity.*
  into activity_record
  from public.activities as activity
  join public.learning_paths as path
    on path.id = activity.learning_path_id
    and path.status = 'published'
  where activity.id = target_activity_id
    and activity.activity_type = 'assignment'
    and activity.completion_mode = 'submission_approved';

  select enrollment.*
  into enrollment_record
  from public.enrollments as enrollment
  join public.learning_paths as path
    on path.course_run_id = enrollment.course_run_id
    and path.id = activity_record.learning_path_id
  where enrollment.profile_id = actor_profile_id
    and enrollment.status in ('active', 'completed')
  order by (enrollment.status = 'active') desc
  limit 1;

  select definition.*
  into definition_record
  from public.assignment_definitions as definition
  where definition.activity_id = target_activity_id;

  if actor_profile_id is null
    or activity_record.id is null
    or enrollment_record.id is null
    or definition_record.activity_id is null
  then
    raise exception using
      errcode = '42501',
      message = 'ASSIGNMENT_ACCESS_FORBIDDEN';
  end if;

  if exists (
    select 1
    from public.activity_prerequisites as prerequisite
    where prerequisite.activity_id = target_activity_id
      and not exists (
        select 1
        from public.activity_completions as completion
        join public.activity_completion_states as completion_state
          on completion_state.completion_id = completion.id
          and completion_state.is_active
        where completion.enrollment_id = enrollment_record.id
          and completion.activity_id = prerequisite.prerequisite_activity_id
      )
  ) then
    raise exception using
      errcode = '55000',
      message = 'ACTIVITY_PREREQUISITES_MISSING';
  end if;

  select submission.*
  into submission_record
  from public.assignment_submissions as submission
  where submission.enrollment_id = enrollment_record.id
    and submission.activity_id = target_activity_id;

  effective_deadline := private.effective_assignment_deadline(
    enrollment_record.id,
    target_activity_id
  );

  return jsonb_build_object(
    'activityId', activity_record.id,
    'courseRunId', enrollment_record.course_run_id,
    'enrollmentId', enrollment_record.id,
    'enrollmentStatus', enrollment_record.status,
    'title', activity_record.title,
    'instructions', definition_record.instructions,
    'assessmentScale', definition_record.assessment_scale,
    'effectiveDeadline', effective_deadline,
    'status', submission_record.status,
    'submissionId', submission_record.id,
    'versions', coalesce(
      (
        select jsonb_agg(
          jsonb_build_object(
            'id', version.id,
            'versionNumber', version.version_number,
            'note', version.note,
            'submittedAt', version.submitted_at,
            'attachments', coalesce(
              (
                select jsonb_agg(
                  jsonb_build_object(
                    'id', asset.id,
                    'filename', asset.original_filename,
                    'mimeType', asset.mime_type,
                    'byteSize', asset.byte_size
                  )
                  order by asset.original_filename
                )
                from public.assignment_attachments as attachment
                join public.media_assets as asset
                  on asset.id = attachment.media_asset_id
                where attachment.submission_version_id = version.id
                  and asset.scan_status = 'clean'
              ),
              '[]'::jsonb
            )
          )
          order by version.version_number
        )
        from public.assignment_submission_versions as version
        where version.submission_id = submission_record.id
      ),
      '[]'::jsonb
    ),
    'reviews', coalesce(
      (
        select jsonb_agg(
          jsonb_build_object(
            'id', review.id,
            'action', review.action,
            'scale', review.scale,
            'resultValue', review.result_value,
            'comment', review.comment,
            'reviewedAt', review.reviewed_at
          )
          order by review.reviewed_at desc
        )
        from public.assignment_reviews as review
        where review.submission_id = submission_record.id
      ),
      '[]'::jsonb
    )
  );
end;
$$;

create or replace function public.get_quiz_for_student(target_activity_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  actor_profile_id uuid;
  enrollment_record public.enrollments%rowtype;
  activity_record public.activities%rowtype;
  quiz_record public.quiz_definitions%rowtype;
  attempts_used integer;
  latest_next_attempt_at timestamptz;
  latest_attempt_id uuid;
begin
  actor_profile_id := private.current_profile_id();

  select activity.*
  into activity_record
  from public.activities as activity
  join public.learning_paths as path
    on path.id = activity.learning_path_id
    and path.status = 'published'
  where activity.id = target_activity_id
    and activity.activity_type in ('quiz', 'knowledge_test')
    and activity.completion_mode = 'quiz_pass';

  select enrollment.*
  into enrollment_record
  from public.enrollments as enrollment
  join public.learning_paths as path
    on path.course_run_id = enrollment.course_run_id
    and path.id = activity_record.learning_path_id
  where enrollment.profile_id = actor_profile_id
    and enrollment.status in ('active', 'completed')
  order by (enrollment.status = 'active') desc
  limit 1;

  select definition.*
  into quiz_record
  from public.quiz_definitions as definition
  where definition.activity_id = target_activity_id
    and definition.is_published
  order by definition.revision_number desc
  limit 1;

  if actor_profile_id is null
    or activity_record.id is null
    or enrollment_record.id is null
    or quiz_record.id is null
  then
    raise exception using
      errcode = '42501',
      message = 'QUIZ_ACCESS_FORBIDDEN';
  end if;

  if exists (
    select 1
    from public.activity_prerequisites as prerequisite
    where prerequisite.activity_id = target_activity_id
      and not exists (
        select 1
        from public.activity_completions as completion
        where completion.enrollment_id = enrollment_record.id
          and completion.activity_id = prerequisite.prerequisite_activity_id
      )
  ) then
    raise exception using
      errcode = '55000',
      message = 'ACTIVITY_PREREQUISITES_MISSING';
  end if;

  select count(*)::integer
  into attempts_used
  from public.quiz_attempts as attempt
  where attempt.enrollment_id = enrollment_record.id
    and attempt.quiz_definition_id = quiz_record.id;

  select attempt.id, attempt.next_attempt_at
  into latest_attempt_id, latest_next_attempt_at
  from public.quiz_attempts as attempt
  where attempt.enrollment_id = enrollment_record.id
    and attempt.quiz_definition_id = quiz_record.id
  order by attempt.submitted_at desc
  limit 1;

  return jsonb_build_object(
    'activityId', activity_record.id,
    'courseRunId', enrollment_record.course_run_id,
    'enrollmentId', enrollment_record.id,
    'enrollmentStatus', enrollment_record.status,
    'quizDefinitionId', quiz_record.id,
    'title', quiz_record.title,
    'passPercent', quiz_record.pass_percent,
    'maxAttempts', quiz_record.max_attempts,
    'retryDelayHours', quiz_record.retry_delay_hours,
    'attemptsUsed', attempts_used,
    'completed', exists (
      select 1
      from public.activity_completions as completion
      where completion.enrollment_id = enrollment_record.id
        and completion.activity_id = target_activity_id
        and private.activity_completion_is_active(completion.id)
    ),
    'nextAttemptAt', latest_next_attempt_at,
    'questions', coalesce(
      (
        select jsonb_agg(
          jsonb_build_object(
            'id', question.id,
            'prompt', question.prompt,
            'points', question.points,
            'options', question.options,
            -- Det deltakeren selv svarte sist, og om det var riktig. Fasiten
            -- på et galt svar sendes aldri.
            'answer', answer.selected_option_id,
            'answerCorrect', answer.selected_option_id = question.correct_option_id
          )
          order by link.sort_order
        )
        from public.quiz_question_links as link
        join public.question_versions as question
          on question.id = link.question_version_id
        left join public.quiz_answers as answer
          on answer.attempt_id = latest_attempt_id
          and answer.question_version_id = question.id
        where link.quiz_definition_id = quiz_record.id
          and question.published_at is not null
      ),
      '[]'::jsonb
    )
  );
end;
$function$;
