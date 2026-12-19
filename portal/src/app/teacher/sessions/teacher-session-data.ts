import type { SupabaseClient } from "@supabase/supabase-js";

import { DEFAULT_PLANNED_MINUTES } from "@/features/attendance/hours";
import { sortDemoParticipants } from "@/features/demo/participants";

import type { SessionAttendanceParticipant } from "./session-attendance";

/** Deltakerne på kurset med oppmøte per samling, til føringen. */
export async function loadTeacherAttendance(
  client: SupabaseClient,
  courseRunId: string,
  sessionIds: readonly string[],
) {
  const [enrollmentsResult, attendanceResult] = await Promise.all([
    client
      .from("enrollments")
      .select("id,profile_id")
      .eq("course_run_id", courseRunId)
      .neq("status", "withdrawn"),
    sessionIds.length
      ? client
          .from("attendance_records")
          .select(
            "enrollment_id,session_id,planned_minutes,present_minutes,absence_note",
          )
          .in("session_id", sessionIds as string[])
      : Promise.resolve({ data: [], error: null }),
  ]);
  if (enrollmentsResult.error || attendanceResult.error) {
    throw new Error("TEACHER_SESSIONS_QUERY_FAILED");
  }

  const enrollmentRows = (enrollmentsResult.data ?? []) as {
    id: string;
    profile_id: string;
  }[];
  const profilesResult = enrollmentRows.length
    ? await client
        .from("profiles")
        .select("id,display_name,club_name")
        .in(
          "id",
          enrollmentRows.map((row) => row.profile_id),
        )
    : { data: [], error: null };
  if (profilesResult.error) throw new Error("TEACHER_SESSIONS_QUERY_FAILED");
  const profileById = new Map(
    (
      (profilesResult.data ?? []) as {
        id: string;
        display_name: string;
        club_name: string | null;
      }[]
    ).map((profile) => [profile.id, profile]),
  );

  const participants = sortDemoParticipants(
    enrollmentRows.map((row) => ({
      enrollmentId: row.id,
      name: profileById.get(row.profile_id)?.display_name ?? "Ukjent deltaker",
      club: profileById.get(row.profile_id)?.club_name ?? null,
    })),
    (participant) => participant.name,
  );

  const records = (attendanceResult.data ?? []) as {
    enrollment_id: string;
    session_id: string;
    planned_minutes: number;
    present_minutes: number;
    absence_note: string | null;
  }[];
  const recordByKey = new Map(
    records.map((record) => [
      `${record.enrollment_id}:${record.session_id}`,
      record,
    ]),
  );

  function participantsFor(sessionId: string): SessionAttendanceParticipant[] {
    return participants.map((participant) => {
      const record = recordByKey.get(
        `${participant.enrollmentId}:${sessionId}`,
      );
      return {
        ...participant,
        plannedMinutes: record?.planned_minutes ?? DEFAULT_PLANNED_MINUTES,
        presentMinutes: record?.present_minutes ?? DEFAULT_PLANNED_MINUTES,
        recorded: Boolean(record),
        absenceNote: record?.absence_note ?? null,
      };
    });
  }

  return { participants, records, participantsFor };
}
