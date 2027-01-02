import type { SupabaseClient } from "@supabase/supabase-js";

import { sessionDateLabel } from "@/features/learning/course-timeline";

export type YouthDriveParticipant = Readonly<{
  enrollmentId: string;
  name: string;
  courseRunId: string;
  courseTitle: string;
  /** null: oppmøtet er ikke ført ennå. */
  present: boolean | null;
}>;

export type YouthDriveView = Readonly<{
  year: number;
  years: readonly number[];
  dateLabel: string;
  started: boolean;
  participants: readonly YouthDriveParticipant[];
}>;

type SessionRow = Readonly<{
  id: string;
  starts_at: string;
  ends_at: string;
  course_runs: Readonly<{ start_year: number }>;
}>;

type SelectionRow = Readonly<{
  enrollment_id: string;
  session_id: string;
  enrollments: Readonly<{
    profiles: Readonly<{ display_name: string }>;
    course_runs: Readonly<{ id: string; title: string }>;
  }>;
}>;

/** Ungdomsdriven er én samling i året, lagt inn på hvert Trener 1-kurs. */
export async function loadYouthDrive(
  admin: SupabaseClient,
  requestedYear: number | null,
  now: Date = new Date(),
): Promise<YouthDriveView | null> {
  const sessionsResult = await admin
    .from("course_sessions")
    .select("id,starts_at,ends_at,course_runs!inner(start_year)")
    .eq("session_type", "youth_drive")
    .neq("course_runs.status", "cancelled")
    .order("starts_at");
  if (sessionsResult.error) throw new Error(sessionsResult.error.message);
  const sessions = (sessionsResult.data ?? []) as unknown as SessionRow[];

  const years = [
    ...new Set(sessions.map((session) => session.course_runs.start_year)),
  ].sort((left, right) => right - left);
  if (years.length === 0) return null;
  const currentYear = now.getFullYear();
  const year =
    requestedYear !== null && years.includes(requestedYear)
      ? requestedYear
      : years.includes(currentYear)
        ? currentYear
        : years[0];
  const ofYear = sessions.filter(
    (session) => session.course_runs.start_year === year,
  );
  const sessionIds = ofYear.map((session) => session.id);

  const [selections, attendance] = await Promise.all([
    admin
      .from("course_session_selections")
      .select(
        "enrollment_id,session_id,enrollments!course_session_selections_enrollment_course_fk(profiles!enrollments_profile_id_fkey(display_name),course_runs!enrollments_course_run_id_fkey(id,title))",
      )
      .in("session_id", sessionIds),
    admin
      .from("attendance_records")
      .select("enrollment_id,present_minutes")
      .in("session_id", sessionIds),
  ]);
  if (selections.error) throw new Error(selections.error.message);
  if (attendance.error) throw new Error(attendance.error.message);
  const presence = new Map(
    (attendance.data ?? []).map((row) => [
      row.enrollment_id as string,
      (row.present_minutes as number) > 0,
    ]),
  );

  return {
    year,
    years,
    dateLabel: sessionDateLabel(
      new Date(ofYear[0].starts_at),
      new Date(ofYear[0].ends_at),
    ),
    started: new Date(ofYear[0].starts_at) <= now,
    participants: ((selections.data ?? []) as unknown as SelectionRow[])
      .map((row) => ({
        enrollmentId: row.enrollment_id,
        name: row.enrollments.profiles.display_name,
        courseRunId: row.enrollments.course_runs.id,
        courseTitle: row.enrollments.course_runs.title,
        present: presence.get(row.enrollment_id) ?? null,
      }))
      .sort((left, right) => left.name.localeCompare(right.name, "nb-NO")),
  };
}
