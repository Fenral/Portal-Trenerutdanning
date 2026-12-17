import { Progress } from "@/components/ui/Progress";
import { Status } from "@/components/ui/Status";
import { loadStudentAttendanceOverview } from "@/features/attendance/student-data";
import {
  ATTENDANCE_CELL_TONE,
  attendanceRequirementStatus,
} from "@/features/attendance/student-overview";
import {
  loadStudentIdentity,
  loadStudentSessionResources,
} from "@/features/content/student-data";
import { COURSE_SCOPE_PARAM } from "@/features/courses/my-courses";
import { CourseSessions } from "@/features/learning/CourseSessions";
import cardStyles from "@/features/learning/CourseSessions.module.css";
import { ResourceLinkList } from "@/features/learning/StudentResources";
import { loadCourseSessionInfos } from "@/features/learning/course-timeline-data";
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

  const [sessions, resources, attendance] = await Promise.all([
    loadCourseSessionInfos(client, identity.courseRunId),
    loadStudentSessionResources(client, identity.courseRunId),
    identity.profileId
      ? loadStudentAttendanceOverview(
          client,
          identity.profileId,
          identity.courseRunId,
        )
      : null,
  ]);
  const grouped = groupSessionResources(sessions, resources);
  const attendanceStatus = attendance
    ? attendanceRequirementStatus(attendance.total)
    : null;

  return (
    <main className={styles.page} id="main-content" tabIndex={-1}>
      <header className={styles.header}>
        <span className={styles.eyebrow}>{identity.courseTitle}</span>
        <h1>Samlinger</h1>
        <p>
          Her finner du presentasjoner og andre filer som hører til hver samling
          i kurset.
        </p>
      </header>

      {attendance && attendanceStatus ? (
        <section
          aria-labelledby="attendance-title"
          className={styles.attendance}
        >
          <div className={styles.attendanceHead}>
            <div>
              <span className={styles.eyebrow}>Oppmøte</span>
              <h2 id="attendance-title">Slik er du ført</h2>
              <p>
                For å fullføre kurset må du være til stede på minst 80 % av de
                obligatoriske samlingene, og alle samlingene må være ført av
                kurslæreren.
              </p>
            </div>
            <div className={styles.attendanceTotal}>
              <Progress
                ariaLabel="Ditt oppmøte mot 80 %-kravet"
                label="Ditt oppmøte"
                value={attendance.total.percentage}
              />
              <Status tone={attendanceStatus.tone}>
                {attendanceStatus.label}
              </Status>
            </div>
          </div>

          {/* role="list": WebKit fjerner listesemantikken når list-style er
              none, og da hører VoiceOver løse rader uten antall. */}
          <ul className={styles.attendanceList} role="list">
            {attendance.sessions.map((row) => (
              <li key={row.sessionId}>
                <div className={styles.attendanceSession}>
                  <strong>{row.title}</strong>
                  <small>{row.dateLabel}</small>
                </div>
                <Status tone={ATTENDANCE_CELL_TONE[row.cell.state]}>
                  {row.cell.label}
                </Status>
                {row.absenceNote ? (
                  <p className={styles.attendanceNote}>{row.absenceNote}</p>
                ) : null}
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {grouped.sessions.length === 0 && grouped.shared.length === 0 ? (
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
        <div className={styles.cards}>
          <CourseSessions sessions={grouped.sessions} />

          {grouped.shared.length ? (
            <section
              aria-labelledby="shared-resources-title"
              className={cardStyles.card}
            >
              <header className={cardStyles.head}>
                <div className={cardStyles.copy}>
                  <h2 id="shared-resources-title">Felles for kurset</h2>
                </div>
                <div className={cardStyles.meta}>
                  <span>
                    {grouped.shared.length}{" "}
                    {grouped.shared.length === 1 ? "fil" : "filer"}
                  </span>
                </div>
              </header>
              <ResourceLinkList resources={grouped.shared} />
            </section>
          ) : null}
        </div>
      )}
    </main>
  );
}
