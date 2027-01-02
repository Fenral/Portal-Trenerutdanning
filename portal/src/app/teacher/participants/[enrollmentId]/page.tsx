import { Notice } from "@/components/ui/Notice";
import Link from "next/link";

import { BackIcon } from "@/features/learning/icons";
import { notFound } from "next/navigation";

import {
  enrollmentCourseRunId,
  requireTeacherRunScope,
} from "@/features/access/teacher-course";
import { withTeacherScope } from "@/features/access/teacher-scope";
import { loadTeacherParticipant } from "@/features/attendance/teacher-data";
import { loadExamOverview } from "@/features/exams/teacher-exams";
import { loadPracticePlanForStaff } from "@/features/practice/plan-data";
import { buildParticipantLearning } from "@/features/studieplan/participant-learning";
import { loadRequirementAttempts } from "@/features/studieplan/requirements";
import { studyPlanFor } from "@/features/studieplan/study-plans";
import { createSupabaseServerClient } from "@/lib/supabase/server";

import { sendReminderAction } from "../actions";
import styles from "../participants.module.css";
import { ParticipantAttendanceView } from "./attendance-editor";

export const dynamic = "force-dynamic";

type PageProps = Readonly<{
  params: Promise<{ enrollmentId: string }>;
  searchParams: Promise<Record<string, string | undefined>>;
}>;

export default async function TeacherParticipantPage({
  params,
  searchParams,
}: PageProps) {
  const [{ enrollmentId }, query] = await Promise.all([params, searchParams]);
  const client = await createSupabaseServerClient();
  const access = await requireTeacherRunScope(
    client,
    `/teacher/participants/${enrollmentId}`,
    query,
    await enrollmentCourseRunId(client, enrollmentId),
  );
  const runId = access.run?.id ?? null;
  const participant = await loadTeacherParticipant(client, enrollmentId);
  if (!participant) notFound();

  const practiceId = participant.modules
    .flatMap((module) => module.activities)
    .find((item) => item.kind === "practice" && item.required)?.id;
  const [overview, attempts, practicePlan] = await Promise.all([
    loadExamOverview(client, participant.courseRunId),
    loadRequirementAttempts(client, enrollmentId),
    // Uten plan vises praksisen bare med status.
    practiceId
      ? loadPracticePlanForStaff(client, enrollmentId, practiceId).catch(
          () => null,
        )
      : null,
  ]);
  const examTitles = new Map(
    overview.exams.map((exam) => [exam.id, exam.title]),
  );
  const overviewRow = overview.rows.find(
    (row) => row.enrollmentId === enrollmentId,
  );
  const learning = buildParticipantLearning({
    modules: participant.modules,
    practicePlan,
    practiceLabel: overviewRow?.practice?.label ?? null,
    exams: (overviewRow?.exams ?? []).map((cell) => ({
      ...cell,
      title: examTitles.get(cell.activityId) ?? "Eksamen",
    })),
    hasExams: Boolean(studyPlanFor(access.run?.level)?.authorization.exams),
    attempts,
    hrefs: {
      pensum: (activityId) =>
        `${withTeacherScope(`/teacher/course?aktivitet=${activityId}`, runId)}#${activityId}`,
      practice: (activityId) =>
        withTeacherScope(
          `/teacher/practice/krav/${enrollmentId}/${activityId}`,
          runId,
        ),
      exam: (submissionId) =>
        submissionId
          ? withTeacherScope(`/teacher/assignments/${submissionId}`, runId)
          : `${withTeacherScope("/teacher/eksamen", runId)}#rad-${enrollmentId}`,
    },
  });

  const reminderNotice = query.notice?.startsWith("reminder-")
    ? query.notice
    : undefined;

  return (
    <main className={styles.page} id="main-content" tabIndex={-1}>
      <Link
        className={styles.backLink}
        href={withTeacherScope("/teacher/participants", runId)}
      >
        <BackIcon />
        Deltakere
      </Link>
      {reminderNotice ? (
        <Notice
          tone={reminderNotice === "reminder-sent" ? "success" : "danger"}
        >
          {reminderNotice === "reminder-sent"
            ? "Påminnelsen er lagt i utsendingskøen. Deltakeren får maks én påminnelse per dag."
            : "Påminnelsen kunne ikke sendes. Prøv igjen senere."}
        </Notice>
      ) : null}
      <ParticipantAttendanceView
        issued={participant.status === "completed"}
        actions={
          <>
            <Link
              className="ds-button"
              data-variant="secondary"
              href={withTeacherScope(`/teacher/inbox/${enrollmentId}`, runId)}
            >
              Melding
            </Link>
            <form action={sendReminderAction}>
              <input name="enrollmentId" type="hidden" value={enrollmentId} />
              <button
                className="ds-button"
                data-variant="secondary"
                type="submit"
              >
                Påminnelse
              </button>
            </form>
          </>
        }
        courseRunId={runId}
        enrollmentId={enrollmentId}
        learning={learning}
        notice={reminderNotice ? undefined : query.notice}
        participant={participant}
        returnPath={withTeacherScope(
          `/teacher/participants/${enrollmentId}`,
          runId,
        )}
      />
    </main>
  );
}
