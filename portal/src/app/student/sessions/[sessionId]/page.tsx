import { notFound } from "next/navigation";

import { loadStudentAttendanceOverview } from "@/features/attendance/student-data";
import { ATTENDANCE_CELL_TONE } from "@/features/attendance/student-overview";
import {
  loadStudentIdentity,
  loadStudentSessionResources,
} from "@/features/content/student-data";
import {
  COURSE_SCOPE_PARAM,
  withCourseScope,
} from "@/features/courses/my-courses";
import {
  SessionDetail,
  type SessionDetailView,
} from "@/features/learning/StudentSessions";
import { themeHref } from "@/features/learning/activity-links";
import { loadCourseSessionInfos } from "@/features/learning/course-timeline-data";
import {
  SHARED_FILES_ID,
  sessionNumbers,
  sessionPageHref,
  sessionTimings,
} from "@/features/learning/session-pages";
import {
  groupProgramWithLinks,
  loadSessionProgram,
} from "@/features/learning/session-program";
import { groupSessionResources } from "@/features/learning/session-resources";
import { loadStudentLearningPath } from "@/features/learning/student-learning-data";
import { pageTitle } from "@/lib/brand";
import { createSupabaseServerClient } from "@/lib/supabase/server";

import styles from "../page.module.css";

export const metadata = {
  title: pageTitle("Samling"),
};

export const dynamic = "force-dynamic";

type PageProps = Readonly<{
  params: Promise<{ sessionId: string }>;
  searchParams: Promise<Record<string, string | undefined>>;
}>;

export default async function StudentSessionPage({
  params,
  searchParams,
}: PageProps) {
  const [{ sessionId }, query, client] = await Promise.all([
    params,
    searchParams,
    createSupabaseServerClient(),
  ]);
  const identity = await loadStudentIdentity(client, query[COURSE_SCOPE_PARAM]);
  const courseRunId = identity.courseRunId;
  if (!courseRunId) notFound();

  const now = new Date();
  const [sessions, resources] = await Promise.all([
    loadCourseSessionInfos(client, courseRunId, now),
    loadStudentSessionResources(client, courseRunId),
  ]);
  const grouped = groupSessionResources(sessions, resources);
  const backHref = withCourseScope("/student/sessions", courseRunId);

  if (sessionId === SHARED_FILES_ID) {
    const view: SessionDetailView = {
      courseTitle: identity.courseTitle,
      backHref,
      kicker: "Hele kurset",
      title: "Felles for kurset",
      timing: null,
      info: null,
      program: [],
      fileGroups: [{ title: "Filer", files: grouped.shared }],
      prepare: [],
      previous: null,
      next: null,
    };
    return (
      <main className={styles.page} id="main-content" tabIndex={-1}>
        <SessionDetail view={view} />
      </main>
    );
  }

  const index = sessions.findIndex((session) => session.id === sessionId);
  if (index === -1) notFound();
  const session = sessions[index];

  const [attendance, learningPath, program] = await Promise.all([
    identity.profileId
      ? loadStudentAttendanceOverview(
          client,
          identity.profileId,
          courseRunId,
          now,
        )
      : null,
    loadStudentLearningPath(client, courseRunId),
    loadSessionProgram(client, session.id),
  ]);

  const numbers = sessionNumbers(sessions);
  const number = numbers.get(session.id) ?? null;
  const files =
    grouped.sessions.find((entry) => entry.session.id === session.id)
      ?.resources ?? [];
  const attendanceRow =
    attendance?.sessions.find((row) => row.sessionId === session.id) ?? null;
  const previous = sessions[index - 1] ?? null;
  const next = sessions[index + 1] ?? null;

  const view: SessionDetailView = {
    courseTitle: identity.courseTitle,
    backHref,
    kicker: number ? `Samling ${number} av ${numbers.size}` : "Ungdomsdriven",
    title: session.title,
    timing: sessionTimings(sessions, now).get(session.id) ?? null,
    info: {
      scheduleLabel: session.scheduleLabel,
      locationText: session.locationText,
      // Samme utvalg som oppmøteføringen: bare førte samlinger teller.
      countsTowardAttendance: attendanceRow !== null,
      attendance: attendanceRow
        ? {
            tone: ATTENDANCE_CELL_TONE[attendanceRow.cell.state],
            label: attendanceRow.cell.label,
            note: attendanceRow.absenceNote,
          }
        : null,
      note: program.note,
    },
    program: groupProgramWithLinks(program.items, files),
    fileGroups: [{ title: "Filer", files }],
    prepare:
      number && learningPath
        ? learningPath.modules
            .filter((module) => module.beforeSessionNumber === number)
            .map((module) => ({
              id: module.id,
              title: module.title,
              href: themeHref(courseRunId, module.id),
              done:
                module.totalCount > 0 &&
                module.completedCount >= module.totalCount,
              progress: `${module.completedCount} av ${module.totalCount}`,
            }))
        : [],
    previous: previous
      ? {
          title: previous.title,
          href: sessionPageHref(previous.id, courseRunId),
        }
      : null,
    next: next
      ? { title: next.title, href: sessionPageHref(next.id, courseRunId) }
      : null,
  };

  return (
    <main className={styles.page} id="main-content" tabIndex={-1}>
      <SessionDetail view={view} />
    </main>
  );
}
