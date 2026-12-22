-- Oppmøte for Selma Dahl på Trener 3 · 2026–2027, så «Oppmøte» på Samlinger
-- viser en prosent i demoen («Midt i studiet»). Samling 1–4 har vært:
-- til stede på tre, 2 av 7 timer fravær på samling 2. Det gir 92 %.
--
-- KUN FOR DEMODATABASEN (og lokal database med demodata). Rører ikke
-- føringer som finnes fra før. Trygg å kjøre flere ganger.

insert into public.attendance_records (
  enrollment_id, course_run_id, session_id, planned_minutes,
  present_minutes, reason, recorded_by, recorded_at, updated_at
)
select enrollment.id, enrollment.course_run_id, session.id, 420,
  case when session.sort_order = 2 then 300 else 420 end,
  'Fiktivt oppmøte for demonstrasjon',
  'c0000000-0000-0000-0000-000000000004',
  session.ends_at, session.ends_at
from public.enrollments as enrollment
join public.course_sessions as session
  on session.course_run_id = enrollment.course_run_id
  and session.session_type = 'regular'
  and session.is_required
  and session.sort_order <= 4
where enrollment.course_run_id = 'b1030000-0000-0000-0000-000000000001'
  and enrollment.profile_id = 'c0000000-0000-0000-0000-000000000007'
on conflict (enrollment_id, session_id) do nothing;
