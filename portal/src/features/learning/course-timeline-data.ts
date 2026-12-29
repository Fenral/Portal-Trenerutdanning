import type { SupabaseClient } from "@supabase/supabase-js";

import { loadEnrollmentAttempts } from "@/features/assessment/attempts";

import { buildRequirementInputs } from "./course-requirements";
import type { StudentLearningPathView } from "./student-learning-data";
import {
  buildCourseTimeline,
  sessionDateLabel,
  sessionScheduleLabel,
  type CourseTimelineView,
} from "./course-timeline";

type SessionRow = Readonly<{
  id: string;
  title: string;
  starts_at: string;
  ends_at: string;
  location_text: string | null;
  session_type: "regular" | "youth_drive";
  sort_order: number;
}>;

export type CourseSessionInfo = Readonly<{
  id: string;
  title: string;
  dateLabel: string;
  /** Dato med klokkeslett, f.eks. «søn 20. sep. · 09:00–16:00». */
  scheduleLabel: string;
  /** Starttidspunkt (ISO), brukes til timeplanen i fraværsføringen. */
  startsAt?: string;
  /** Sluttidspunkt (ISO). */
  endsAt?: string;
  locationText: string | null;
  isYouthDrive: boolean;
}>;

export type CourseScheduleView = Readonly<{
  timeline: CourseTimelineView;
  sessions: readonly CourseSessionInfo[];
}>;

function toSessionInfo(session: SessionRow, now: Date): CourseSessionInfo {
  return {
    id: session.id,
    title: session.title,
    startsAt: session.starts_at,
    endsAt: session.ends_at,
    dateLabel: sessionDateLabel(
      new Date(session.starts_at),
      new Date(session.ends_at),
      now,
    ),
    scheduleLabel: sessionScheduleLabel(
      new Date(session.starts_at),
      new Date(session.ends_at),
      now,
    ),
    locationText: session.location_text,
    isYouthDrive: session.session_type === "youth_drive",
  };
}

export async function loadCourseSessionInfos(
  client: SupabaseClient,
  courseRunId: string,
  now: Date = new Date(),
  options: Readonly<{ attendanceTrackedOnly?: boolean }> = {},
): Promise<readonly CourseSessionInfo[]> {
  let query = client
    .from("course_sessions")
    .select("id,title,starts_at,ends_at,location_text,session_type,sort_order")
    .eq("course_run_id", courseRunId);
  if (options.attendanceTrackedOnly) {
    // Samme filter som oppmøteføringen i attendance/teacher-data.ts.
    query = query.eq("session_type", "regular").eq("is_required", true);
  }
  const { data, error } = await query.order("starts_at");

  if (error) {
    throw new Error(`COURSE_SESSIONS_QUERY_FAILED:${error.message}`);
  }

  return ((data ?? []) as SessionRow[]).map((session) =>
    toSessionInfo(session, now),
  );
}

export async function loadCourseSchedule(
  client: SupabaseClient,
  learningPath: StudentLearningPathView,
  now: Date = new Date(),
): Promise<CourseScheduleView> {
  const [sessionsResult, attempts] = await Promise.all([
    client
      .from("course_sessions")
      .select(
        "id,title,starts_at,ends_at,location_text,session_type,sort_order",
      )
      .eq("course_run_id", learningPath.courseRunId)
      .order("starts_at"),
    loadEnrollmentAttempts(client, [learningPath.enrollmentId]),
  ]);
  if (sessionsResult.error) {
    throw new Error(
      `COURSE_SCHEDULE_QUERY_FAILED:${sessionsResult.error.message}`,
    );
  }

  const sessionRows = (sessionsResult.data ?? []) as SessionRow[];

  // Fristen for forsøket deltakeren er på.
  const deadlineByActivity = new Map<string, string>();
  for (const activity of learningPath.activities) {
    const attempt = attempts.find(learningPath.enrollmentId, activity.id);
    if (activity.activityType === "assignment" && attempt) {
      deadlineByActivity.set(activity.id, attempt.deadline);
    }
  }

  // Tidslinja må lese SAMME tilstand som aktivitetslista, ellers viser innsendt
  // praksis «Gjenstår» i «Krav uten frist» mens lista sier «Til vurdering»
  // (SOL #5, P1). learningPath har allerede nyeste versjon per aktivitet.
  const submissionStateByActivity = new Map<string, string>(
    learningPath.activities
      .filter((activity) => activity.submissionState !== null)
      .map((activity) => [activity.id, activity.submissionState as string]),
  );

  const deadlines = buildRequirementInputs(
    // Kontrollspørsmål til et pensumtema er en del av pensumet, ikke et eget
    // arbeidskrav. I løpsoversikten ville de druknet fristene.
    learningPath.activities
      .filter((activity) => !activity.pensumActivityId)
      .map((activity) => ({
        id: activity.id,
        title: activity.title,
        activityType: activity.activityType,
        completionMode: activity.completionMode,
        required: activity.required,
        completed: activity.completed,
        accessState: activity.access.state,
      })),
    deadlineByActivity,
    submissionStateByActivity,
    learningPath.courseRunId,
  );

  const timeline = buildCourseTimeline(
    sessionRows.map((session) => ({
      id: session.id,
      title: session.title,
      startsAt: new Date(session.starts_at),
      endsAt: new Date(session.ends_at),
    })),
    deadlines,
    now,
  );

  return {
    timeline,
    sessions: sessionRows.map((session) => toSessionInfo(session, now)),
  };
}
