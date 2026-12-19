import type { SupabaseClient } from "@supabase/supabase-js";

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

type DefinitionRow = Readonly<{
  activity_id: string;
  default_deadline: string;
}>;

type OverrideRow = Readonly<{
  activity_id: string;
  deadline: string;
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
  const assignmentActivities = learningPath.activities.filter(
    (activity) => activity.activityType === "assignment",
  );
  const assignmentIds = assignmentActivities.map((activity) => activity.id);

  const [sessionsResult, definitionsResult, overridesResult] =
    await Promise.all([
      client
        .from("course_sessions")
        .select(
          "id,title,starts_at,ends_at,location_text,session_type,sort_order",
        )
        .eq("course_run_id", learningPath.courseRunId)
        .order("starts_at"),
      assignmentIds.length > 0
        ? client
            .from("assignment_definitions")
            .select("activity_id,default_deadline")
            .in("activity_id", assignmentIds)
        : Promise.resolve({ data: [], error: null }),
      assignmentIds.length > 0
        ? client
            .from("assignment_deadline_overrides")
            .select("activity_id,deadline")
            .eq("enrollment_id", learningPath.enrollmentId)
            .in("activity_id", assignmentIds)
            .order("created_at", { ascending: false })
        : Promise.resolve({ data: [], error: null }),
    ]);

  for (const result of [sessionsResult, definitionsResult, overridesResult]) {
    if (result.error) {
      throw new Error(`COURSE_SCHEDULE_QUERY_FAILED:${result.error.message}`);
    }
  }

  const sessionRows = (sessionsResult.data ?? []) as SessionRow[];
  const definitionRows = (definitionsResult.data ?? []) as DefinitionRow[];
  const overrideRows = (overridesResult.data ?? []) as OverrideRow[];

  // Nyeste override per aktivitet vinner (radene er sortert synkende).
  const overrideByActivity = new Map<string, string>();
  for (const override of overrideRows) {
    if (!overrideByActivity.has(override.activity_id)) {
      overrideByActivity.set(override.activity_id, override.deadline);
    }
  }

  // Effektiv frist per aktivitet: individuell overstyring slår standardfrist.
  const deadlineByActivity = new Map<string, string>();
  for (const definition of definitionRows) {
    deadlineByActivity.set(
      definition.activity_id,
      overrideByActivity.get(definition.activity_id) ??
        definition.default_deadline,
    );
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
