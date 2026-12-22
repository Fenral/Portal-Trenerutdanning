import { notFound } from "next/navigation";

import { requireTeacherCourseScope } from "@/features/access/teacher-course";
import { TeacherSessionTabs } from "@/features/teacher-dashboard/SectionTabs";
import { withTeacherScope } from "@/features/access/teacher-scope";
import { summarizeSessionAttendance } from "@/features/attendance/session-summary";
import { loadTeacherSessionResources } from "@/features/content/student-data";
import {
  SessionsOverview,
  type SessionListItem,
} from "@/features/learning/StudentSessions";
import { loadCourseSessionInfos } from "@/features/learning/course-timeline-data";
import {
  SHARED_FILES_ID,
  sessionDateTile,
  sessionTimings,
} from "@/features/learning/session-pages";
import { groupSessionResources } from "@/features/learning/session-resources";
import { pageTitle } from "@/lib/brand";
import { createSupabaseServerClient } from "@/lib/supabase/server";

import pageStyles from "@/app/student/sessions/page.module.css";

import { loadTeacherAttendance } from "./teacher-session-data";

export const dynamic = "force-dynamic";

export const metadata = {
  title: pageTitle("Samlinger"),
};

/**
 * Kurslærerens samlinger: samme oversikt som deltakerne ser, med føringen
 * per samling. Programmet, teksten og oppmøtet redigeres på samlingssiden.
 */
export default async function TeacherSessionsPage({
  searchParams,
}: Readonly<{
  searchParams: Promise<Record<string, string | undefined>>;
}>) {
  const client = await createSupabaseServerClient();
  const access = await requireTeacherCourseScope(
    client,
    "/teacher/sessions",
    await searchParams,
  );
  if (!access.isTeacher) notFound();
  const run = access.run;

  if (!run) {
    return (
      <main className={pageStyles.page} id="main-content" tabIndex={-1}>
        <header className={pageStyles.header}>
          <h1>Samlinger</h1>
          <p>Ingen kurs ennå.</p>
        </header>
      </main>
    );
  }

  const now = new Date();
  const [sessions, tracked, resources] = await Promise.all([
    loadCourseSessionInfos(client, run.id, now),
    loadCourseSessionInfos(client, run.id, now, {
      attendanceTrackedOnly: true,
    }),
    loadTeacherSessionResources(client, run.id),
  ]);
  const trackedIds = new Set(tracked.map((session) => session.id));
  const attendance = await loadTeacherAttendance(client, run.id, [
    ...trackedIds,
  ]);
  const summaries = summarizeSessionAttendance(
    attendance.records.map((record) => ({
      sessionId: record.session_id,
      plannedMinutes: record.planned_minutes,
      presentMinutes: record.present_minutes,
    })),
  );
  const grouped = groupSessionResources(sessions, resources);
  const timings = sessionTimings(sessions, now);
  const total = attendance.participants.length;

  const items: SessionListItem[] = grouped.sessions.map(({ session }) => {
    const summary = summaries.get(session.id);
    return {
      id: session.id,
      title: session.title,
      href: withTeacherScope(`/teacher/sessions/${session.id}`, run.id),
      isYouthDrive: session.isYouthDrive,
      dateLabel: session.dateLabel,
      locationText: session.locationText,
      tile: sessionDateTile(session),
      timing: timings.get(session.id) ?? null,
      attendance: !trackedIds.has(session.id)
        ? null
        : summary
          ? {
              tone: summary.registered >= total ? "success" : "warning",
              label: `Ført ${summary.registered} av ${total}`,
            }
          : { tone: "neutral", label: "Ikke ført" },
    };
  });

  return (
    <main className={pageStyles.page} id="main-content" tabIndex={-1}>
      <header className={pageStyles.header}>
        <h1>Samlinger</h1>
      </header>
      <TeacherSessionTabs active="sessions" courseRunId={run.id} />

      {items.length === 0 ? (
        <p>Ingen samlinger ennå.</p>
      ) : (
        <SessionsOverview
          attendance={null}
          items={items}
          shared={
            grouped.shared.length
              ? {
                  href: withTeacherScope(
                    `/teacher/sessions/${SHARED_FILES_ID}`,
                    run.id,
                  ),
                }
              : null
          }
        />
      )}
    </main>
  );
}
