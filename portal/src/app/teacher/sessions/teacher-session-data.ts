import type { SupabaseClient } from "@supabase/supabase-js";

import { defaultPlannedMinutes } from "@/features/attendance/hours";
import { sortDemoParticipants } from "@/features/demo/participants";

import type { SessionAttendanceParticipant } from "./session-attendance";
import type { SessionCatchUp } from "./session-catch-ups";

/** Deltakerne på kurset med oppmøte per samling, til føringen. */
export async function loadTeacherAttendance(
  client: SupabaseClient,
  courseRunId: string,
  sessionIds: readonly string[],
) {
  const [enrollmentsResult, attendanceResult, sessionsResult] =
    await Promise.all([
      client
        .from("enrollments")
        .select("id,profile_id")
        .eq("course_run_id", courseRunId)
        .neq("status", "withdrawn"),
      sessionIds.length
        ? client
            .from("attendance_records")
            .select(
              "enrollment_id,session_id,planned_minutes,present_minutes,absence_note,caught_up_at",
            )
            .in("session_id", sessionIds as string[])
        : Promise.resolve({ data: [], error: null }),
      sessionIds.length
        ? client
            .from("course_sessions")
            .select("id,starts_at,ends_at")
            .in("id", sessionIds as string[])
        : Promise.resolve({ data: [], error: null }),
    ]);
  if (
    enrollmentsResult.error ||
    attendanceResult.error ||
    sessionsResult.error
  ) {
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
    caught_up_at: string | null;
  }[];
  const recordByKey = new Map(
    records.map((record) => [
      `${record.enrollment_id}:${record.session_id}`,
      record,
    ]),
  );

  const plannedBySession = new Map(
    (
      (sessionsResult.data ?? []) as {
        id: string;
        starts_at: string;
        ends_at: string;
      }[]
    ).map((session) => [
      session.id,
      defaultPlannedMinutes(session.starts_at, session.ends_at),
    ]),
  );

  function participantsFor(sessionId: string): SessionAttendanceParticipant[] {
    const planned =
      plannedBySession.get(sessionId) ?? defaultPlannedMinutes(null, null);
    return participants.map((participant) => {
      const record = recordByKey.get(
        `${participant.enrollmentId}:${sessionId}`,
      );
      return {
        ...participant,
        plannedMinutes: record?.planned_minutes ?? planned,
        presentMinutes: record?.present_minutes ?? planned,
        recorded: Boolean(record),
        absenceNote: record?.absence_note ?? null,
        caughtUpAt: record?.caught_up_at ?? null,
      };
    });
  }

  return { participants, records, participantsFor };
}

/** Deltakere fra andre kurs som tar igjen samlingen her. */
export async function loadSessionCatchUps(
  client: SupabaseClient,
  sessionId: string,
): Promise<SessionCatchUp[]> {
  const result = await client.rpc("list_session_catch_ups", {
    target_session_ids: [sessionId],
  });
  if (result.error) throw new Error("TEACHER_SESSIONS_QUERY_FAILED");
  return (
    (result.data ?? []) as {
      enrollment_id: string;
      display_name: string;
      course_title: string;
      session_title: string;
    }[]
  ).map((row) => ({
    enrollmentId: row.enrollment_id,
    name: row.display_name,
    courseTitle: row.course_title,
    sessionTitle: row.session_title,
  }));
}
