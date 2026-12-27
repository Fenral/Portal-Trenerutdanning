import { ConsumeNotice } from "@/components/ui/ConsumeNotice";
import { requireTeacherCourseScope } from "@/features/access/teacher-course";
import { loadParticipantFigures } from "@/features/attendance/participant-table-data";
import {
  loadMovedParticipants,
  loadTeacherParticipants,
} from "@/features/attendance/teacher-data";
import { EXAM_NOTICES } from "@/features/exams/exam-notices";
import { loadFollowUpByEnrollment } from "@/features/pace/teacher-follow-up-data";
import { createSupabaseServerClient } from "@/lib/supabase/server";

import { ParticipantList } from "./participant-list";

import styles from "./participants.module.css";

export const dynamic = "force-dynamic";

export default async function TeacherParticipantsPage({
  searchParams,
}: Readonly<{
  searchParams: Promise<Record<string, string | undefined>>;
}>) {
  const client = await createSupabaseServerClient();
  const query = await searchParams;
  const access = await requireTeacherCourseScope(
    client,
    "/teacher/participants",
    query,
  );
  const runId = access.run?.id ?? null;
  const krav = query.krav;
  const [participants, moved] = await Promise.all([
    loadTeacherParticipants(client, runId),
    loadMovedParticipants(client, runId),
  ]);
  const [followUpByEnrollment, figuresByEnrollment] = await Promise.all([
    loadFollowUpByEnrollment(client, participants),
    loadParticipantFigures(client, runId, participants),
  ]);
  const notice = query.notice ? EXAM_NOTICES[query.notice] : undefined;

  return (
    <main className={styles.page} id="main-content" tabIndex={-1}>
      {notice ? (
        <p
          className={styles.notice}
          data-error={notice.error}
          role={notice.error ? "alert" : "status"}
        >
          {notice.text}
          <ConsumeNotice />
        </p>
      ) : null}

      <ParticipantList
        courseRunId={runId}
        figuresByEnrollment={figuresByEnrollment}
        initialEnrollmentId={query.deltaker ?? null}
        kravId={krav ?? null}
        followUpByEnrollment={followUpByEnrollment}
        participants={participants}
      />

      {moved.length > 0 ? (
        <details className="nivaa-fold">
          <summary>
            <h2>Flyttet ({moved.length})</h2>
          </summary>
          <ul className={styles.movedList}>
            {moved.map((participant) => (
              <li key={participant.enrollmentId}>
                <strong>{participant.studentName}</strong>
                <span>{participant.note}</span>
              </li>
            ))}
          </ul>
        </details>
      ) : null}
    </main>
  );
}
