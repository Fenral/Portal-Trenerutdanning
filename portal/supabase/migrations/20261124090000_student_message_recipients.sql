-- STU-03: studenten må kunne STARTE en samtale, ikke bare svare.
--
-- public.send_message tillater allerede at studenten sender til kurslærer/
-- kursleder på eget kull, men studentflaten hadde ingen måte å finne dem på:
-- role_assignments-RLS viser bare egne roller, og profiles-RLS skjuler
-- lærerprofiler for studenter. public.message_thread_counterparts dekker bare
-- motparter man ALLEREDE har en tråd med.
--
-- Denne definer-funksjonen speiler nøyaktig autorisasjonen i send_message sin
-- studentleg (egen enrollment i status active/completed + mottaker med
-- course_teacher/course_lead på kurset). Den lekker kun navnet på personer
-- studenten uansett har lov til å sende melding til — ingen e-post, ingen
-- klubb, ingen andre profiler.

create function public.student_message_recipients()
returns table (
  enrollment_id uuid,
  course_run_id uuid,
  course_title text,
  profile_id uuid,
  display_name text
)
language sql
stable
security definer
set search_path = ''
as $$
  select distinct
    enrollment.id,
    enrollment.course_run_id,
    course_run.title,
    staff.id,
    staff.display_name
  from public.enrollments as enrollment
  join public.course_runs as course_run
    on course_run.id = enrollment.course_run_id
  join public.role_assignments as assignment
    on assignment.revoked_at is null
    and assignment.role = any(
      array['course_teacher', 'course_lead']::public.portal_role[]
    )
    and (
      assignment.course_run_id = enrollment.course_run_id
      or assignment.course_template_id = course_run.template_id
    )
  join public.profiles as staff
    on staff.id = assignment.profile_id
  where enrollment.profile_id = private.current_profile_id()
    and enrollment.status in ('active', 'completed')
    and staff.id <> private.current_profile_id()
  order by staff.display_name, enrollment.id;
$$;

revoke all on function public.student_message_recipients()
from public, anon, authenticated;

grant execute on function public.student_message_recipients()
to authenticated;
