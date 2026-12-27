-- E-post til deltakeren ved vurdering, ny frist og klart diplom (punkt 5).
-- Flyttet og avlyst samling køes i private.announce_session_change.
--
-- E-posten sier at noe har skjedd og lenker til portalen. Karakter,
-- begrunnelse og kommentar sendes aldri.

create function private.enqueue_participant_email(
  target_enrollment_id uuid,
  template text,
  event_key text,
  details jsonb default '{}'::jsonb
)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.outbox_events (event_type, idempotency_key, payload)
  values (
    'notification.email',
    template || ':' || event_key,
    details || jsonb_build_object(
      'template', template, 'enrollmentId', target_enrollment_id)
  )
  on conflict (idempotency_key) do nothing;
$$;

revoke all on function private.enqueue_participant_email(uuid, text, text, jsonb)
  from public, anon, authenticated;

-- Lenken i e-posten går rett til oppgaven det gjelder.
create function private.student_activity_path(
  target_enrollment_id uuid,
  target_activity_id uuid
)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select case activity.activity_type::text
      when 'practice' then '/student/practice'
      else '/student/assignments/' || activity.id::text
    end || '?kurs=' || enrollment.course_run_id::text
  from public.enrollments as enrollment, public.activities as activity
  where enrollment.id = target_enrollment_id
    and activity.id = target_activity_id;
$$;

revoke all on function private.student_activity_path(uuid, uuid)
  from public, anon, authenticated;

create function private.email_new_deadline()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.enqueue_participant_email(
    new.enrollment_id, 'new_deadline', new.id::text,
    jsonb_build_object(
      'deadlineAt', new.deadline,
      'path', private.student_activity_path(
        new.enrollment_id, new.activity_id)));
  return new;
end;
$$;

create trigger assignment_deadline_overrides_email
after insert on public.assignment_deadline_overrides
for each row execute function private.email_new_deadline();

create function private.email_assignment_review()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  target_enrollment_id uuid;
  target_activity_id uuid;
  new_deadline timestamptz;
begin
  -- Gjenåpning er ingen vurdering; en eventuell ny frist har sin egen e-post.
  if new.action = 'reopen' then return new; end if;

  select submission.enrollment_id, submission.activity_id
  into target_enrollment_id, target_activity_id
  from public.assignment_submissions as submission
  where submission.id = new.submission_id;

  -- Vurdering med ny frist blir én e-post, ikke to.
  if new.deadline_override_id is not null then
    delete from public.outbox_events
    where idempotency_key = 'new_deadline:' || new.deadline_override_id::text
      and status = 'pending';
    select deadline_override.deadline into new_deadline
    from public.assignment_deadline_overrides as deadline_override
    where deadline_override.id = new.deadline_override_id;
  end if;

  perform private.enqueue_participant_email(
    target_enrollment_id, 'review_result', 'assignment:' || new.id::text,
    jsonb_strip_nulls(jsonb_build_object(
      'deadlineAt', new_deadline,
      'path', private.student_activity_path(
        target_enrollment_id, target_activity_id))));
  return new;
end;
$$;

create trigger assignment_reviews_email
after insert on public.assignment_reviews
for each row execute function private.email_assignment_review();

create function private.email_exam_result()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.enqueue_participant_email(
    new.enrollment_id, 'review_result', 'exam:' || new.id::text,
    jsonb_build_object('path', private.student_activity_path(
      new.enrollment_id, new.activity_id)));
  return new;
end;
$$;

create trigger exam_results_email
after insert on public.exam_results
for each row execute function private.email_exam_result();

create function private.email_practice_review()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  target_enrollment_id uuid;
  target_activity_id uuid;
begin
  select submission.enrollment_id, submission.activity_id
  into target_enrollment_id, target_activity_id
  from public.practice_submissions as submission
  where submission.id = new.submission_id;
  perform private.enqueue_participant_email(
    target_enrollment_id, 'review_result', 'practice:' || new.id::text,
    jsonb_build_object('path', private.student_activity_path(
      target_enrollment_id, target_activity_id)));
  return new;
end;
$$;

create trigger practice_submission_events_email
after insert on public.practice_submission_events
for each row when (new.event_type <> 'submitted')
execute function private.email_practice_review();

create function private.email_practice_requirement_review()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- Flere krav vurdert samme dag blir én e-post.
  perform private.enqueue_participant_email(
    new.enrollment_id, 'review_result',
    'practice_requirement:' || new.enrollment_id::text || ':'
      || new.status::text || ':'
      || to_char(new.occurred_at at time zone 'Europe/Oslo', 'YYYY-MM-DD'),
    (select jsonb_build_object('path',
        private.student_activity_path(new.enrollment_id, requirement.activity_id)
          || '#krav-' || requirement.id::text)
     from public.practice_requirements as requirement
     where requirement.id = new.requirement_id));
  return new;
end;
$$;

create trigger practice_requirement_events_email
after insert on public.practice_requirement_events
for each row when (new.status in ('approved', 'revision_required'))
execute function private.email_practice_requirement_review();

create function private.email_certificate()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.enqueue_participant_email(
    new.enrollment_id, 'completion', new.id::text,
    jsonb_build_object('path', '/student/certificates'));
  return new;
end;
$$;

create trigger certificates_email
after insert on public.certificates
for each row execute function private.email_certificate();

revoke all on function private.email_new_deadline() from public, anon, authenticated;
revoke all on function private.email_assignment_review() from public, anon, authenticated;
revoke all on function private.email_exam_result() from public, anon, authenticated;
revoke all on function private.email_practice_review() from public, anon, authenticated;
revoke all on function private.email_practice_requirement_review() from public, anon, authenticated;
revoke all on function private.email_certificate() from public, anon, authenticated;
