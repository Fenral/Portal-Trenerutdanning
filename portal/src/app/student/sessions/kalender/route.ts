import { notFound } from "next/navigation";

import { buildCalendar, calendarFileName } from "@/features/calendar/ics";
import type { CalendarEvent } from "@/features/calendar/ics";
import { COURSE_SCOPE_PARAM } from "@/features/courses/my-courses";
import { loadCourseSessionInfos } from "@/features/learning/course-timeline-data";
import { loadStudentLearningPath } from "@/features/learning/student-learning-data";
import { getApplicationUrl } from "@/lib/supabase/environment";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

type DeadlineRow = Readonly<{ activity_id: string; default_deadline: string }>;
type OverrideRow = Readonly<{ activity_id: string; deadline: string }>;

/**
 * Kalenderfil for studentens kurs: alle samlinger og innleveringsfristene
 * som gjelder henne (individuell frist slår standardfristen). Lastes ned fra
 * Samlinger og åpnes i telefonens eller Outlooks kalender.
 */
export async function GET(request: Request): Promise<Response> {
  const client = await createSupabaseServerClient();
  const requested = new URL(request.url).searchParams.get(COURSE_SCOPE_PARAM);
  const learningPath = await loadStudentLearningPath(
    client,
    requested ?? undefined,
  );
  if (!learningPath) notFound();

  const courseRunId = learningPath.courseRunId;
  const assignmentIds = learningPath.activities
    .filter((activity) => activity.activityType === "assignment")
    .map((activity) => activity.id);

  const [sessions, definitions, overrides] = await Promise.all([
    loadCourseSessionInfos(client, courseRunId),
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
  if (definitions.error || overrides.error) {
    throw new Error("CALENDAR_DEADLINES_QUERY_FAILED");
  }

  const deadlineByActivity = new Map<string, string>();
  for (const row of (definitions.data ?? []) as DeadlineRow[]) {
    if (row.default_deadline) {
      deadlineByActivity.set(row.activity_id, row.default_deadline);
    }
  }
  // Radene er sortert nyeste først; første overstyring per aktivitet vinner.
  const overridden = new Set<string>();
  for (const row of (overrides.data ?? []) as OverrideRow[]) {
    if (overridden.has(row.activity_id)) continue;
    overridden.add(row.activity_id);
    deadlineByActivity.set(row.activity_id, row.deadline);
  }

  const baseUrl = getApplicationUrl().replace(/\/$/, "");
  const scoped = (path: string) =>
    `${baseUrl}${path}?${COURSE_SCOPE_PARAM}=${encodeURIComponent(courseRunId)}`;

  const events: CalendarEvent[] = [];
  for (const session of sessions) {
    if (!session.startsAt || !session.endsAt) continue;
    events.push({
      uid: `samling-${session.id}@trenerutdanning`,
      title: `${learningPath.courseTitle}: ${session.title}`,
      start: new Date(session.startsAt),
      end: new Date(session.endsAt),
      location: session.locationText,
      url: scoped(`/student/sessions/${session.id}`),
    });
  }
  for (const activity of learningPath.activities) {
    const deadline = deadlineByActivity.get(activity.id);
    if (!deadline || activity.completed) continue;
    events.push({
      uid: `frist-${activity.id}-${learningPath.enrollmentId}@trenerutdanning`,
      title: `Frist: ${activity.title}`,
      start: new Date(deadline),
      description: `Innlevering i ${learningPath.courseTitle}`,
      url: scoped(`/student/assignments/${activity.id}`),
    });
  }

  const body = buildCalendar({ name: learningPath.courseTitle, events });
  return new Response(body, {
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": `attachment; filename="${calendarFileName(
        learningPath.courseTitle,
      )}"`,
      "Cache-Control": "private, no-store",
    },
  });
}
