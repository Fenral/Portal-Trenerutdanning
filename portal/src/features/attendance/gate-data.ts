import type { SupabaseClient } from "@supabase/supabase-js";

import {
  calculateAttendance,
  meetsAttendanceRequirement,
} from "./percentage";

/**
 * Oppmøte per påmelding, hentet med NØYAKTIG det samlingsutvalget
 * `private.course_completion_evaluation` bruker: obligatoriske
 * `regular`-samlinger. Uten filteret teller en fraværsføring på en
 * ungdomsdrive-samling mot 80 %-kravet i rapportene og på adminsiden, mens
 * DB-porten og studentens egen flate ser bort fra den — samme person får da
 * to ulike oppmøteprosenter avhengig av hvem som ser.
 */
export type EnrollmentAttendance = Readonly<{
  plannedMinutes: number;
  presentMinutes: number;
  rawRatio: number;
  displayPercentage: number;
  recordedSessionCount: number;
  requiredSessionCount: number;
  meetsRequirement: boolean;
}>;

const EMPTY: EnrollmentAttendance = {
  plannedMinutes: 0,
  presentMinutes: 0,
  rawRatio: 0,
  displayPercentage: 0,
  recordedSessionCount: 0,
  requiredSessionCount: 0,
  meetsRequirement: false,
};

export function emptyAttendance(
  requiredSessionCount = 0,
): EnrollmentAttendance {
  return { ...EMPTY, requiredSessionCount };
}

function assertNoQueryError(error: { message: string } | null): void {
  if (error) throw new Error(`ATTENDANCE_GATE_QUERY_FAILED:${error.message}`);
}

export async function loadAttendanceGate(
  client: SupabaseClient,
  enrollments: readonly Readonly<{ id: string; courseRunId: string }>[],
): Promise<Map<string, EnrollmentAttendance>> {
  const result = new Map<string, EnrollmentAttendance>();
  if (enrollments.length === 0) return result;

  const courseRunIds = [...new Set(enrollments.map((row) => row.courseRunId))];
  const sessionsResult = await client
    .from("course_sessions")
    .select("id,course_run_id")
    .in("course_run_id", courseRunIds)
    .eq("is_required", true)
    .eq("session_type", "regular");
  assertNoQueryError(sessionsResult.error);

  const sessionRows = (sessionsResult.data ?? []) as ReadonlyArray<{
    id: string;
    course_run_id: string;
  }>;
  const requiredCountByRun = new Map<string, number>();
  for (const session of sessionRows) {
    requiredCountByRun.set(
      session.course_run_id,
      (requiredCountByRun.get(session.course_run_id) ?? 0) + 1,
    );
  }

  const sessionIds = sessionRows.map((session) => session.id);
  const recordsResult = sessionIds.length
    ? await client
        .from("attendance_records")
        .select("enrollment_id,session_id,planned_minutes,present_minutes")
        .in(
          "enrollment_id",
          enrollments.map((row) => row.id),
        )
        .in("session_id", sessionIds)
    : { data: [], error: null };
  assertNoQueryError(recordsResult.error);

  const recordsByEnrollment = new Map<
    string,
    { plannedMinutes: number; presentMinutes: number }[]
  >();
  for (const row of (recordsResult.data ?? []) as ReadonlyArray<{
    enrollment_id: string;
    planned_minutes: number;
    present_minutes: number;
  }>) {
    const records = recordsByEnrollment.get(row.enrollment_id) ?? [];
    records.push({
      plannedMinutes: row.planned_minutes,
      presentMinutes: row.present_minutes,
    });
    recordsByEnrollment.set(row.enrollment_id, records);
  }

  for (const enrollment of enrollments) {
    const requiredSessionCount =
      requiredCountByRun.get(enrollment.courseRunId) ?? 0;
    const records = recordsByEnrollment.get(enrollment.id) ?? [];
    const totals = calculateAttendance(records);
    result.set(enrollment.id, {
      plannedMinutes: totals.plannedMinutes,
      presentMinutes: totals.presentMinutes,
      rawRatio: totals.rawRatio,
      displayPercentage: totals.displayPercentage,
      recordedSessionCount: records.length,
      requiredSessionCount,
      meetsRequirement: meetsAttendanceRequirement({
        rawRatio: totals.rawRatio,
        recordedSessionCount: records.length,
        requiredSessionCount,
      }),
    });
  }

  return result;
}
