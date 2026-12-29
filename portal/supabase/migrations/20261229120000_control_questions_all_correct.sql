-- Kontrollspørsmålene er ingen prøve (besluttet av Sivert 29.12.2026): fire
-- spørsmål per tema, og alle må være riktige. Avløser fem spørsmål og 80 %.
-- Ingen ventetid eller grense for forsøk. Temaer som alt er fullført, står.

-- Quizer endres aldri, så hver får en ny revisjon uten spørsmålet som går ut.
with latest as (
  select distinct on (definition.activity_id) definition.*
  from public.quiz_definitions as definition
  where definition.is_published
  order by definition.activity_id, definition.revision_number desc
), revision as (
  insert into public.quiz_definitions (
    activity_id, revision_number, title, pass_percent, max_attempts,
    retry_delay_hours, is_published, created_by, created_at, published_at
  )
  select latest.activity_id,
    (select max(other.revision_number) + 1 from public.quiz_definitions as other
      where other.activity_id = latest.activity_id),
    latest.title, 100, null, 0, true, latest.created_by, now(), now()
  from latest
  returning id, activity_id
), remaining as (
  select revision.id as quiz_definition_id, link.question_version_id,
    row_number() over (partition by revision.id order by link.sort_order) as position
  from revision
  join latest on latest.activity_id = revision.activity_id
  join public.quiz_question_links as link on link.quiz_definition_id = latest.id
  join public.question_versions as question on question.id = link.question_version_id
  where question.question_key not in (
    't1-trenerrollen-2',
    't1-aldersrelatert-1-5',
    't1-ballfluktslovene-5',
    't1-impact-1',
    't1-begreper-3',
    't2-d-plane-4',
    't2-svinggeometri-5',
    't2-juniorgolf-5',
    't2-treningslaere-og-kroppen-4',
    't2-trening-av-egenskapene-5',
    't2-banestrategi-3',
    't2-sunn-idrett-3',
    't2-idrettsernaering-1-2',
    't2-idrettsernaering-2-2',
    't2-ren-utover-3',
    't3-fra-treff-3',
    't3-treffpunkt-5',
    't3-lie-5',
    't3-leddene-5',
    't3-grepet-5',
    't3-statistikk-5',
    't3-belastning-2',
    'practice-planning-share'
  )
)
insert into public.quiz_question_links (quiz_definition_id, question_version_id, sort_order)
select quiz_definition_id, question_version_id, position
from remaining
where position <= 4;

-- Bare de gale svarene tas på nytt, så siden må vite hva som var riktig.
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
    and enrollment.status = 'active'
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
