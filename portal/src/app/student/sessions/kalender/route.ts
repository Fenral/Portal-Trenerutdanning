import { notFound } from "next/navigation";

import { loadEnrollmentAttempts } from "@/features/assessment/attempts";
import { buildCalendar, calendarFileName } from "@/features/calendar/ics";
import type { CalendarEvent } from "@/features/calendar/ics";
import { COURSE_SCOPE_PARAM } from "@/features/courses/my-courses";
import { loadCourseSessionInfos } from "@/features/learning/course-timeline-data";
import { loadStudentLearningPath } from "@/features/learning/student-learning-data";
import { getApplicationUrl } from "@/lib/supabase/environment";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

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
  const [sessions, attempts] = await Promise.all([
    loadCourseSessionInfos(client, courseRunId),
    loadEnrollmentAttempts(client, [learningPath.enrollmentId]),
  ]);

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
    // Praksisen har egen side og føres løpende; kalenderen viser eksamener.
    if (activity.activityType !== "assignment" || activity.completed) continue;
    const attempt = attempts.find(learningPath.enrollmentId, activity.id);
    if (!attempt || attempt.exhausted) continue;
    events.push({
      uid: `frist-${activity.id}-${learningPath.enrollmentId}@trenerutdanning`,
      title: `Frist: ${activity.title}`,
      start: new Date(attempt.deadline),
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
