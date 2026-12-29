import type { SupabaseClient } from "@supabase/supabase-js";

import { loadCourseSessionInfos } from "@/features/learning/course-timeline-data";

import {
  buildStudentAttendance,
  type StudentAttendanceOverview,
} from "./student-overview";

function assertNoQueryError(error: { message: string } | null): void {
  if (error)
    throw new Error(`STUDENT_ATTENDANCE_QUERY_FAILED:${error.message}`);
}

/**
 * Studentens eget oppmøte på kurset. Samlingsutvalget er det samme filteret
 * som oppmøteføringen og databaseporten bruker (obligatorisk + `regular`);
 * ungdomsdriven og valgfrie samlinger teller ikke mot 80 %-kravet.
 *
 * Returnerer null når studenten ikke har en påmelding på kurset eller kurset
 * ikke har oppmøteførte samlinger — da skal flaten ikke vise noe krav.
 */
export async function loadStudentAttendanceOverview(
  client: SupabaseClient,
  viewerProfileId: string,
  courseRunId: string,
  now: Date = new Date(),
): Promise<StudentAttendanceOverview | null> {
  // RLS gir studenten egne rader, men kursstab ser hele kullet: uten
  // profilfilteret ville en lærer på /student/sessions fått en tilfeldig
  // deltakers oppmøte presentert som sitt eget.
  const enrollmentResult = await client
    .from("enrollments")
    .select("id")
    .eq("course_run_id", courseRunId)
    .eq("profile_id", viewerProfileId)
    .limit(1);
  assertNoQueryError(enrollmentResult.error);
  const enrollmentId = enrollmentResult.data?.[0]?.id as string | undefined;
  if (!enrollmentId) return null;

  const [sessions, records] = await Promise.all([
    loadCourseSessionInfos(client, courseRunId, now, {
      attendanceTrackedOnly: true,
    }),
    client
      .from("attendance_records")
      .select(
        "session_id,planned_minutes,present_minutes,absence_note,caught_up_at",
      )
      .eq("enrollment_id", enrollmentId),
  ]);
  assertNoQueryError(records.error);
  if (sessions.length === 0) return null;

  return buildStudentAttendance(
    sessions.map((session) => ({
      id: session.id,
      title: session.title,
      dateLabel: session.dateLabel,
      endsAt: session.endsAt ?? null,
    })),
    (records.data ?? []).map((row) => ({
      sessionId: row.session_id as string,
      plannedMinutes: row.planned_minutes as number,
      presentMinutes: row.present_minutes as number,
      // Studenten ser hvor samlingen er tatt igjen, på samme linje som fravær.
      absenceNote:
        row.caught_up_at && (row.present_minutes as number) > 0
          ? `Tatt igjen: ${row.caught_up_at as string}`
          : ((row.absence_note as string | null) ?? null),
    })),
    now,
  );
}
