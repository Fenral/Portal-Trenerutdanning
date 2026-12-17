import type { SupabaseClient } from "@supabase/supabase-js";

import {
  loadTeacherAssignmentQueue,
  type TeacherAssignmentQueueItem,
} from "@/features/assessment/assignments/teacher-data";
import { loadTeacherPracticeQueue } from "@/features/practice/teacher-data";

import {
  findSessionMissingAttendance,
  splitAssignmentQueue,
  type SessionEnd,
} from "./queue";

export type TeacherDashboard = Readonly<{
  awaitingTeacher: readonly TeacherAssignmentQueueItem[];
  awaitingStudent: readonly TeacherAssignmentQueueItem[];
  practiceWaiting: number;
  unreadMessages: number;
  sessionMissingAttendance: SessionEnd | null;
}>;

function assertNoQueryError(error: { message: string } | null): void {
  if (error) throw new Error(`TEACHER_DASHBOARD_QUERY_FAILED:${error.message}`);
}

/**
 * Alt læreren må vite for å velge neste handling, i én visning. Spørringene
 * mot oppmøte er egne og bevisst enkle: dashbordet skal ikke bli avhengig av
 * oppmøteflatens interne datamodell.
 */
export async function loadTeacherDashboard(
  client: SupabaseClient,
  courseRunId: string | null,
  now: Date = new Date(),
): Promise<TeacherDashboard> {
  const [assignments, practice, unreadResult] = await Promise.all([
    loadTeacherAssignmentQueue(client),
    loadTeacherPracticeQueue(client),
    // Sesjonsbundet: RPC-en slår opp profilen selv, så flaten slipper et
    // oppslag den ikke har tilgang til.
    client.rpc("unread_message_count"),
  ]);
  assertNoQueryError(unreadResult.error);
  const unreadMessages = (unreadResult.data as number | null) ?? 0;

  const { awaitingTeacher, awaitingStudent } =
    splitAssignmentQueue(assignments);

  // Oppmøtesignalet må gjelde ETT kull. Å sammenligne én samling med alle
  // aktive deltakere på tvers av kull ga et tall som aldri kunne gå opp.
  // Avholdte samlinger filtreres i spørringen, ellers kunne tjue fremtidige
  // samlinger skjult alle tidligere.
  const [sessionsResult, enrollmentsResult] = courseRunId
    ? await Promise.all([
        client
          .from("course_sessions")
          .select("id,title,ends_at")
          .eq("course_run_id", courseRunId)
          .eq("session_type", "regular")
          .eq("is_required", true)
          .lt("ends_at", now.toISOString())
          .order("ends_at", { ascending: false })
          .limit(20),
        // Samme roster som oppmøtematrisen (/teacher/attendance): alle unntatt
        // trukne. Et snevrere sett («active» alene) ville latt en føring på en
        // invitert deltaker skjule at en aktiv deltaker mangler føring —
        // samme skjulte manko som LÆR-01, bare med en annen statusverdi.
        client
          .from("enrollments")
          .select("id")
          .eq("course_run_id", courseRunId)
          .neq("status", "withdrawn"),
      ])
    : [
        { data: [], error: null },
        { data: [], error: null },
      ];
  assertNoQueryError(sessionsResult.error);
  assertNoQueryError(enrollmentsResult.error);

  type SessionRow = Readonly<{ id: string; title: string; ends_at: string }>;
  const sessions: SessionEnd[] = (
    (sessionsResult.data ?? []) as SessionRow[]
  ).map((row) => ({ id: row.id, title: row.title, endsAt: row.ends_at }));
  const rosterEnrollmentIds = new Set(
    ((enrollmentsResult.data ?? []) as { id: string }[]).map((row) => row.id),
  );
  const participantCount = rosterEnrollmentIds.size;

  // Telleren må gjelde SAMME enrollment-ID-sett som nevneren
  // (participantCount) — ellers kan en føring på en trukket deltaker skjule
  // at en deltaker i rosteret mangler føring (LÆR-01). Filtreringen skjer i
  // minnet: en .in() med hundrevis av enrollment-UUID-er ville sprengt
  // URL-grensen i proxyen foran PostgREST og felt hele dashbordet.
  const recordedCountBySession = new Map<string, number>();
  if (sessions.length > 0 && rosterEnrollmentIds.size > 0) {
    const attendanceResult = await client
      .from("attendance_records")
      .select("session_id,enrollment_id")
      .eq("course_run_id", courseRunId as string)
      .in(
        "session_id",
        sessions.map((session) => session.id),
      );
    assertNoQueryError(attendanceResult.error);

    for (const row of (attendanceResult.data ?? []) as {
      session_id: string;
      enrollment_id: string;
    }[]) {
      if (!rosterEnrollmentIds.has(row.enrollment_id)) continue;
      recordedCountBySession.set(
        row.session_id,
        (recordedCountBySession.get(row.session_id) ?? 0) + 1,
      );
    }
  }

  return {
    awaitingTeacher,
    awaitingStudent,
    practiceWaiting: practice.filter((item) => item.status === "submitted")
      .length,
    unreadMessages,
    sessionMissingAttendance:
      participantCount > 0
        ? findSessionMissingAttendance(
            sessions,
            recordedCountBySession,
            participantCount,
            now,
          )
        : null,
  };
}
