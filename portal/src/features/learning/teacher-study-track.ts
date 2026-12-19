import type { SupabaseClient } from "@supabase/supabase-js";

import { withTeacherScope } from "@/features/access/teacher-scope";

import {
  buildStudyTrack,
  type StudyTrackView,
  type TrackRequirementInput,
} from "./study-track";

type SessionRow = Readonly<{
  id: string;
  title: string;
  starts_at: string;
  ends_at: string;
  location_text: string | null;
}>;

type ActivityRow = Readonly<{
  id: string;
  title: string;
  activity_type: string;
  required: boolean;
}>;

type DefinitionRow = Readonly<{
  activity_id: string;
  default_deadline: string;
}>;

const REQUIREMENT_TYPES = new Set([
  "assignment",
  "practice",
  "quiz",
  "knowledge_test",
]);

/**
 * Kullets løp for kurslæreren: samme elementtyper som studenten ser, men
 * lenkene går til lærerens arbeidsflater. Ingen «fullført»-tilstand per
 * element — det er per deltaker, ikke per kull.
 */
export async function loadTeacherStudyTrack(
  client: SupabaseClient,
  courseRunId: string,
  learningPathId: string | null,
  now: Date = new Date(),
): Promise<StudyTrackView | null> {
  const [sessionsResult, activitiesResult] = await Promise.all([
    client
      .from("course_sessions")
      .select("id,title,starts_at,ends_at,location_text")
      .eq("course_run_id", courseRunId)
      .order("starts_at"),
    learningPathId
      ? client
          .from("activities")
          .select("id,title,activity_type,required")
          .eq("learning_path_id", learningPathId)
          .order("sort_order")
      : Promise.resolve({ data: [], error: null }),
  ]);

  for (const result of [sessionsResult, activitiesResult]) {
    if (result.error) {
      throw new Error(`TEACHER_TRACK_QUERY_FAILED:${result.error.message}`);
    }
  }

  const activities = ((activitiesResult.data ?? []) as ActivityRow[]).filter(
    (activity) => REQUIREMENT_TYPES.has(activity.activity_type),
  );

  const definitionsResult = activities.length
    ? await client
        .from("assignment_definitions")
        .select("activity_id,default_deadline")
        .in(
          "activity_id",
          activities.map((activity) => activity.id),
        )
    : { data: [], error: null };
  if (definitionsResult.error) {
    throw new Error(
      `TEACHER_TRACK_QUERY_FAILED:${definitionsResult.error.message}`,
    );
  }

  const deadlineByActivity = new Map(
    ((definitionsResult.data ?? []) as DefinitionRow[]).map((row) => [
      row.activity_id,
      row.default_deadline,
    ]),
  );

  const sessions = (sessionsResult.data ?? []) as SessionRow[];
  if (sessions.length === 0 && activities.length === 0) return null;

  const requirements: TrackRequirementInput[] = activities.map((activity) => {
    const deadline = deadlineByActivity.get(activity.id);
    return {
      id: activity.id,
      title: activity.title,
      kind:
        activity.activity_type === "practice"
          ? "practice"
          : activity.activity_type === "assignment"
            ? "deadline"
            : "milestone",
      detail: null,
      date: deadline ? new Date(deadline) : null,
      // Deltakerlista er der læreren ser hvem som har levert hva.
      href: withTeacherScope(
        `/teacher/participants?krav=${activity.id}`,
        courseRunId,
      ),
      state:
        deadline && new Date(deadline).getTime() < now.getTime()
          ? "overdue"
          : "upcoming",
    };
  });

  return buildStudyTrack({
    sessions: sessions.map((session) => ({
      id: session.id,
      title: session.title,
      startsAt: new Date(session.starts_at),
      endsAt: new Date(session.ends_at),
      locationText: session.location_text,
    })),
    requirements,
    now,
    sessionHref: (id) =>
      withTeacherScope(`/teacher/sessions/${id}`, courseRunId),
    goalHref: withTeacherScope("/teacher/participants", courseRunId),
  });
}
