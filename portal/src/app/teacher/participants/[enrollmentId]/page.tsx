import Link from "next/link";

import { BackIcon } from "@/features/learning/icons";
import { notFound } from "next/navigation";

import {
  enrollmentCourseRunId,
  requireTeacherRunScope,
} from "@/features/access/teacher-course";
import { withTeacherScope } from "@/features/access/teacher-scope";
import { loadTeacherParticipant } from "@/features/attendance/teacher-data";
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
        <p
          className={styles.notice}
          role={reminderNotice === "reminder-sent" ? "status" : "alert"}
        >
          {reminderNotice === "reminder-sent"
            ? "✓ Påminnelsen er lagt i utsendingskøen. Deltakeren får maks én påminnelse per dag."
            : "✕ Påminnelsen kunne ikke sendes. Prøv igjen senere."}
        </p>
      ) : null}
      <ParticipantAttendanceView
        actions={
          <>
            <Link
              className="nivaa-button nivaa-button--secondary"
              href={withTeacherScope(`/teacher/inbox/${enrollmentId}`, runId)}
            >
              Melding
            </Link>
            <form action={sendReminderAction}>
              <input name="enrollmentId" type="hidden" value={enrollmentId} />
              <button
                className="nivaa-button nivaa-button--secondary"
                type="submit"
              >
                Påminnelse
              </button>
            </form>
          </>
        }
        courseRunId={runId}
        enrollmentId={enrollmentId}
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
