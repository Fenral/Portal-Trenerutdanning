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
import { countSessionPrograms } from "@/features/learning/session-program";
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
          <span className={pageStyles.eyebrow}>Kursplan</span>
          <h1>Samlinger</h1>
          <p>Samlingene vises her når du er kurslærer på et kurs.</p>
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
  const [attendance, programCounts] = await Promise.all([
    loadTeacherAttendance(client, run.id, [...trackedIds]),
    countSessionPrograms(
      client,
      sessions.map((session) => session.id),
    ),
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

  const items: SessionListItem[] = grouped.sessions.map(
    ({ session, resources: files }) => {
      const summary = summaries.get(session.id);
      return {
        id: session.id,
        title: session.title,
        href: withTeacherScope(`/teacher/sessions/${session.id}`, run.id),
        isYouthDrive: session.isYouthDrive,
        scheduleLabel: session.scheduleLabel,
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
        fileCount: files.length,
        programCount: programCounts.get(session.id) ?? 0,
      };
    },
  );

  return (
    <main className={pageStyles.page} id="main-content" tabIndex={-1}>
      <header className={pageStyles.header}>
        <span className={pageStyles.eyebrow}>{run.title}</span>
        <h1>Samlinger</h1>
        <p>
          Åpne en samling for å skrive program og informasjon til deltakerne og
          føre oppmøte.
        </p>
      </header>
      <TeacherSessionTabs active="sessions" courseRunId={run.id} />

      {items.length === 0 ? (
        <section className={pageStyles.emptyState}>
          <span aria-hidden="true">◇</span>
          <h2>Ingen samlinger er lagt inn ennå</h2>
          <p>Samlingene vises her når kursplanen er klar.</p>
        </section>
      ) : (
        <SessionsOverview
          attendance={null}
          items={items}
          shared={
            grouped.shared.length
              ? {
                  count: grouped.shared.length,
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
