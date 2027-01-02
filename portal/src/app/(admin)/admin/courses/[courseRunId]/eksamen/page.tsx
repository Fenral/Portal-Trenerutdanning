import { TextField } from "@/components/ui/Field";
import { Notice } from "@/components/ui/Notice";
import Link from "next/link";
import { notFound } from "next/navigation";

import { ConsumeNotice } from "@/components/ui/ConsumeNotice";
import { isAdministrator } from "@/features/access/require-administrator";
import { loadTeacherAssignmentQueue } from "@/features/assessment/assignments/teacher-data";
import {
  ExamTable,
  examDeadlineLabel,
  type ExamCellContext,
} from "@/features/exams/ExamTable";
import styles from "@/features/exams/ExamTable.module.css";
import { loadExamOverview } from "@/features/exams/teacher-exams";
import { BackIcon, ChevronIcon } from "@/features/learning/icons";
import { pageTitle } from "@/lib/brand";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";

import courseStyles from "../page.module.css";
import { grantExamDeadlineAction, reopenAttemptAction } from "./actions";
import { EXAM_NOTICES } from "./exam-notices";
import { ExamResultForm } from "./ExamResultForm";

export const dynamic = "force-dynamic";

export const metadata = {
  title: pageTitle("Eksamen"),
};

type PageProps = Readonly<{
  params: Promise<{ courseRunId: string }>;
  searchParams: Promise<{ notice?: string }>;
}>;

/** Gir et brukt forsøk tilbake med ny frist. Årsaken spørres det ikke etter. */
function ReopenForm({
  cell,
  courseRunId,
  row,
}: Pick<ExamCellContext, "cell" | "row"> & Readonly<{ courseRunId: string }>) {
  if (!cell.reopen) return null;
  const { attempt, exhausted } = cell.reopen;
  return (
    <form
      action={reopenAttemptAction}
      className={exhausted ? styles.form : `${styles.form} ${styles.second}`}
    >
      <input name="courseRunId" type="hidden" value={courseRunId} />
      <input name="enrollmentId" type="hidden" value={row.enrollmentId} />
      <input name="activityId" type="hidden" value={cell.activityId} />
      {exhausted ? null : (
        <strong>Gyldig fravær: forsøk {attempt} teller ikke</strong>
      )}
      <TextField label="Ny frist" name="deadline" required type="date" />
      <div className={styles.buttons}>
        {exhausted ? (
          <button
            className="ds-button"
            data-variant="primary"
            name="kind"
            type="submit"
            value="extra"
          >
            Åpne ekstra
          </button>
        ) : null}
        <button
          className="ds-button"
          data-variant="secondary"
          name="kind"
          type="submit"
          value="absence"
        >
          Gyldig fravær
        </button>
      </div>
    </form>
  );
}

function CellForms({
  cell,
  commonDeadline,
  courseRunId,
  examTitle,
  row,
}: ExamCellContext & Readonly<{ courseRunId: string }>) {
  // Ligger inni skjemaet som alt er der, så raden ikke får enda en knapp.
  const absence =
    cell.reopen && !cell.reopen.exhausted ? (
      <ReopenForm cell={cell} courseRunId={courseRunId} row={row} />
    ) : null;
  return (
    <>
      {cell.registerHere ? (
        <details className={styles.register}>
          <summary
            className="ds-button"
            data-color="neutral"
            data-density="compact"
            data-variant="secondary"
          >
            {cell.passed ? "Endre" : "Registrer"}
            <span className="nivaa-sr-only">
              {" "}
              {examTitle} for {row.name}
            </span>
          </summary>
          <ExamResultForm
            activityId={cell.activityId}
            courseRunId={courseRunId}
            enrollmentId={row.enrollmentId}
            examTitle={examTitle}
            studentName={row.name}
          />
          {absence}
        </details>
      ) : null}
      {cell.deadline ? (
        <details className={styles.register}>
          <summary
            className="ds-button"
            data-color="neutral"
            data-density="compact"
            data-variant="secondary"
          >
            {commonDeadline ? "Ny frist" : examDeadlineLabel(cell.deadline)}
            <span className="nivaa-sr-only">
              , gi {row.name} ny frist på {examTitle}
            </span>
          </summary>
          <form action={grantExamDeadlineAction} className={styles.form}>
            <input name="courseRunId" type="hidden" value={courseRunId} />
            <input name="enrollmentId" type="hidden" value={row.enrollmentId} />
            <input name="activityId" type="hidden" value={cell.activityId} />
            <TextField label="Ny frist" name="deadline" required type="date" />
            <TextField
              label="Begrunnelse"
              maxLength={1000}
              minLength={3}
              name="reason"
              required
            />
            <div className={styles.buttons}>
              <button
                className="ds-button"
                data-variant="primary"
                type="submit"
              >
                Lagre
              </button>
            </div>
          </form>
          {absence}
        </details>
      ) : null}
      {cell.reopen?.exhausted ? (
        <details className={styles.register}>
          <summary
            className="ds-button"
            data-color="neutral"
            data-density="compact"
            data-variant="secondary"
          >
            Ekstra forsøk
            <span className="nivaa-sr-only">
              {" "}
              for {row.name} på {examTitle}
            </span>
          </summary>
          <ReopenForm cell={cell} courseRunId={courseRunId} row={row} />
        </details>
      ) : null}
    </>
  );
}

/** Vurdering, resultat og nye frister for alle eksamenene på kurset. */
export default async function AdminExamPage({
  params,
  searchParams,
}: PageProps) {
  const [{ courseRunId }, query, client] = await Promise.all([
    params,
    searchParams,
    createSupabaseServerClient(),
  ]);
  const {
    data: { user },
  } = await client.auth.getUser();
  const admin = createSupabaseAdminClient();
  if (!user || !(await isAdministrator(user.id, admin))) notFound();

  const course = await admin
    .from("course_runs")
    .select("id,title")
    .eq("id", courseRunId)
    .maybeSingle();
  if (course.error || !course.data) notFound();

  const [overview, queue] = await Promise.all([
    loadExamOverview(client, courseRunId),
    loadTeacherAssignmentQueue(client, courseRunId),
  ]);
  const waiting = queue.filter((item) => item.status === "submitted");
  const path = `/admin/courses/${courseRunId}/eksamen`;
  const notice = query.notice ? EXAM_NOTICES[query.notice] : undefined;

  return (
    <main className={courseStyles.page} id="main-content" tabIndex={-1}>
      <Link
        className={courseStyles.backLink}
        href={`/admin/courses/${courseRunId}`}
      >
        <BackIcon />
        {course.data.title}
      </Link>
      <header className={courseStyles.hero}>
        <h1>Eksamen</h1>
      </header>
      {notice ? (
        <>
          <Notice tone={notice.error ? "danger" : "success"}>
            {notice.text}
          </Notice>
          <ConsumeNotice />
        </>
      ) : null}

      {waiting.length > 0 ? (
        <section aria-labelledby="waiting-title">
          <h2 id="waiting-title">Til vurdering ({waiting.length})</h2>
          <ol className="nivaa-row-list">
            {waiting.map((item) => (
              <li key={item.submissionId}>
                <Link
                  className={`nivaa-row-button ${styles.waitingRow}`}
                  href={`${path}/${item.submissionId}`}
                >
                  <strong>{item.studentName}</strong>
                  <span>{item.activityTitle}</span>
                  <ChevronIcon className={styles.chevron} />
                </Link>
              </li>
            ))}
          </ol>
        </section>
      ) : null}

      <ExamTable
        actions={(context) => (
          <CellForms {...context} courseRunId={courseRunId} />
        )}
        overview={overview}
        participantHref={(enrollmentId) =>
          `/admin/courses/${courseRunId}/frister?deltaker=${enrollmentId}`
        }
        practiceHref={(row) =>
          `/admin/courses/${courseRunId}/praksis/${row.enrollmentId}`
        }
        submissionHref={(submissionId) => `${path}/${submissionId}`}
      />
    </main>
  );
}
