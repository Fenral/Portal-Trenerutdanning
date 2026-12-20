import { loadStudentAttendanceOverview } from "@/features/attendance/student-data";
import {
  ATTENDANCE_CELL_TONE,
  attendanceRequirementStatus,
  studentAttendancePercentage,
} from "@/features/attendance/student-overview";
import {
  loadStudentIdentity,
  loadStudentSessionResources,
} from "@/features/content/student-data";
import { COURSE_SCOPE_PARAM } from "@/features/courses/my-courses";
import { loadCourseSessionInfos } from "@/features/learning/course-timeline-data";
import {
  SessionsOverview,
  type SessionListItem,
} from "@/features/learning/StudentSessions";
import {
  SHARED_FILES_ID,
  sessionDateTile,
  sessionPageHref,
  sessionTimings,
} from "@/features/learning/session-pages";
import { countSessionPrograms } from "@/features/learning/session-program";
import { groupSessionResources } from "@/features/learning/session-resources";
import { createSupabaseServerClient } from "@/lib/supabase/server";

import styles from "./page.module.css";
import { pageTitle } from "@/lib/brand";

export const metadata = {
  title: pageTitle("Samlinger"),
};

export const dynamic = "force-dynamic";

type PageProps = Readonly<{
  searchParams: Promise<Record<string, string | undefined>>;
}>;

export default async function StudentSessionsPage({ searchParams }: PageProps) {
  const [client, query] = await Promise.all([
    createSupabaseServerClient(),
    searchParams,
  ]);
  const identity = await loadStudentIdentity(client, query[COURSE_SCOPE_PARAM]);

  if (!identity.courseRunId) {
    return (
      <main className={styles.page} id="main-content" tabIndex={-1}>
        <header className={styles.header}>
          <span className={styles.eyebrow}>Kursplan</span>
          <h1>Samlinger</h1>
          <p>Samlingene dukker opp her når du er meldt inn i et kurs.</p>
        </header>
      </main>
    );
  }

  const courseRunId = identity.courseRunId;
  const now = new Date();
  const [sessions, resources, attendance] = await Promise.all([
    loadCourseSessionInfos(client, courseRunId, now),
    loadStudentSessionResources(client, courseRunId),
    identity.profileId
      ? loadStudentAttendanceOverview(
          client,
          identity.profileId,
          courseRunId,
          now,
        )
      : null,
  ]);
  const grouped = groupSessionResources(sessions, resources);
  const programCounts = await countSessionPrograms(
    client,
    sessions.map((session) => session.id),
  );
  const timings = sessionTimings(sessions, now);
  const attendanceBySession = new Map(
    (attendance?.sessions ?? []).map((row) => [row.sessionId, row]),
  );
  const attendanceStatus = attendance
    ? attendanceRequirementStatus(attendance.total)
    : null;
  const items: SessionListItem[] = grouped.sessions.map(
    ({ session, resources: files }) => {
      const row = attendanceBySession.get(session.id);
      return {
        id: session.id,
        title: session.title,
        href: sessionPageHref(session.id, courseRunId),
        isYouthDrive: session.isYouthDrive,
        scheduleLabel: session.scheduleLabel,
        locationText: session.locationText,
        tile: sessionDateTile(session),
        timing: timings.get(session.id) ?? null,
        attendance: row
          ? {
              tone: ATTENDANCE_CELL_TONE[row.cell.state],
              label: row.cell.label,
            }
          : null,
        fileCount: files.length,
        programCount: programCounts.get(session.id) ?? 0,
      };
    },
  );

  return (
    <main className={styles.page} id="main-content" tabIndex={-1}>
      <header className={styles.header}>
        <span className={styles.eyebrow}>{identity.courseTitle}</span>
        <h1>Samlinger</h1>
        {/* Vanlig lenke, ikke <Link>: ruta svarer med en fil. */}
        <a
          className={styles.calendarLink}
          download
          href={`/student/sessions/kalender?${COURSE_SCOPE_PARAM}=${encodeURIComponent(courseRunId)}`}
        >
          Legg samlinger og frister i kalenderen (.ics)
        </a>
      </header>

      {items.length === 0 && grouped.shared.length === 0 ? (
        <section
          aria-labelledby="sessions-empty-title"
          className={styles.emptyState}
        >
          <span aria-hidden="true">◇</span>
          <h2 id="sessions-empty-title">Ingen samlinger er lagt inn ennå</h2>
          <p>
            Når kurslæreren planlegger samlinger og publiserer filer, finner du
            dem her.
          </p>
        </section>
      ) : (
        <SessionsOverview
          attendance={
            attendance && attendanceStatus
              ? {
                  percentage: studentAttendancePercentage(attendance.total),
                  tone: attendanceStatus.tone,
                  label: attendanceStatus.label,
                }
              : null
          }
          items={items}
          shared={
            grouped.shared.length
              ? {
                  count: grouped.shared.length,
                  href: sessionPageHref(SHARED_FILES_ID, courseRunId),
                }
              : null
          }
        />
      )}
    </main>
  );
}
