import { TextareaField } from "@/components/ui/Field";
import Link from "next/link";

import { BackIcon } from "@/features/learning/icons";
import { notFound } from "next/navigation";

import {
  enrollmentCourseRunId,
  requireTeacherRunScope,
} from "@/features/access/teacher-course";
import { withTeacherScope } from "@/features/access/teacher-scope";

import { MessageThread } from "@/components/ui/MessageThread";
import threadStyles from "@/components/ui/MessageThread.module.css";
import { ThreadNotice } from "@/components/ui/ThreadNotice";
import { loadTeacherThread } from "@/features/messaging/data";
import { createSupabaseServerClient } from "@/lib/supabase/server";

import styles from "../../teacher.module.css";
import { sendTeacherMessageAction } from "../actions";
import { pageTitle } from "@/lib/brand";

export const metadata = {
  title: pageTitle("Samtale med deltaker"),
};

export const dynamic = "force-dynamic";

const NOTICES: Record<string, { text: string; tone: "ok" | "error" }> = {
  "message-sent": { text: "Meldingen er sendt.", tone: "ok" },
  "message-error": {
    text: "Meldingen kunne ikke sendes. Prøv igjen senere.",
    tone: "error",
  },
  "message-invalid": {
    text: "Skriv en melding på 1–4000 tegn.",
    tone: "error",
  },
};

type PageProps = Readonly<{
  params: Promise<{ enrollmentId: string }>;
  searchParams: Promise<Record<string, string | undefined>>;
}>;

export default async function TeacherThreadPage({
  params,
  searchParams,
}: PageProps) {
  const [{ enrollmentId }, query] = await Promise.all([params, searchParams]);
  const client = await createSupabaseServerClient();
  const access = await requireTeacherRunScope(
    client,
    `/teacher/inbox/${enrollmentId}`,
    query,
    await enrollmentCourseRunId(client, enrollmentId),
  );
  const runId = access.run?.id ?? null;
  const thread = await loadTeacherThread(client, enrollmentId);
  if (!thread) notFound();

  const notice = query.notice ? NOTICES[query.notice] : undefined;

  return (
    <main className={styles.page} id="main-content" tabIndex={-1}>
      <Link
        className={styles.backLink}
        href={withTeacherScope("/teacher/inbox", runId)}
      >
        <BackIcon />
        Meldinger
      </Link>

      <header className={styles.detailHero}>
        <div>
          <h1>{thread.participantName}</h1>
          <p>
            <Link
              className="nivaa-text-link"
              href={withTeacherScope(
                `/teacher/participants/${thread.enrollmentId}`,
                runId,
              )}
            >
              Profil
            </Link>
          </p>
        </div>
      </header>

      {notice ? <ThreadNotice text={notice.text} tone={notice.tone} /> : null}

      <MessageThread
        counterpartName={thread.participantName}
        messages={thread.messages}
        viewerProfileId={thread.viewerProfileId}
      />

      {thread.enrollmentActive ? (
        <form
          action={sendTeacherMessageAction}
          className={threadStyles.composer}
        >
          <input
            name="enrollmentId"
            type="hidden"
            value={thread.enrollmentId}
          />
          <input
            name="recipientProfileId"
            type="hidden"
            value={thread.participantProfileId}
          />
          <TextareaField
            label="Melding"
            maxLength={4000}
            name="body"
            required
            rows={4}
          />
          <div className={threadStyles.composerFooter}>
            <button className="ds-button" data-variant="primary" type="submit">
              Send
            </button>
          </div>
        </form>
      ) : (
        <p className={threadStyles.readState}>Ikke lenger aktiv kursplass.</p>
      )}
    </main>
  );
}
