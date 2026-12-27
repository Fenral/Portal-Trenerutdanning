import Link from "next/link";

import { Status } from "@/components/ui/Status";
import { requireTeacherCourseScope } from "@/features/access/teacher-course";
import { withTeacherScope } from "@/features/access/teacher-scope";
import {
  loadExamOverview,
  type ExamCell,
} from "@/features/exams/teacher-exams";
import { pageTitle } from "@/lib/brand";
import { createSupabaseServerClient } from "@/lib/supabase/server";

import teacherStyles from "../teacher.module.css";
import { grantExamDeadlineAction, recordExamResultAction } from "./actions";
import styles from "./page.module.css";

export const metadata = {
  title: pageTitle("Eksamen"),
};

export const dynamic = "force-dynamic";

const NOTICES: Readonly<Record<string, { text: string; error: boolean }>> = {
  passed: { text: "Registrert som godkjent.", error: false },
  failed: { text: "Registrert som ikke godkjent.", error: false },
  comment: {
    text: "Skriv en begrunnelse når eksamenen ikke er godkjent.",
    error: true,
  },
  deadline: { text: "Ny frist er lagret.", error: false },
  "deadline-invalid": {
    text: "Velg en dato fram i tid, og skriv en kort begrunnelse.",
    error: true,
  },
  "deadline-error": {
    text: "Fristen ble ikke lagret. Last siden på nytt og prøv igjen.",
    error: true,
  },
  error: { text: "Resultatet ble ikke lagret. Prøv igjen.", error: true },
};

type PageProps = Readonly<{
  searchParams: Promise<Record<string, string | undefined>>;
}>;

function RegisterForm({
  cell,
  enrollmentId,
  examTitle,
  studentName,
}: Readonly<{
  cell: ExamCell;
  enrollmentId: string;
  examTitle: string;
  studentName: string;
}>) {
  return (
    <details className={styles.register}>
      <summary>{cell.passed ? "Endre" : "Registrer"}</summary>
      <form action={recordExamResultAction} className={styles.form}>
        <input name="enrollmentId" type="hidden" value={enrollmentId} />
        <input name="activityId" type="hidden" value={cell.activityId} />
        <label>
          <span>
            Begrunnelse <small>(ved ikke godkjent)</small>
          </span>
          <textarea
            aria-label={`Begrunnelse for ${examTitle}, ${studentName}`}
            maxLength={2000}
            name="comment"
            rows={2}
          />
        </label>
        <div className={styles.buttons}>
          <button
            className="nivaa-button nivaa-button--primary"
            name="intent"
            type="submit"
            value="pass"
          >
            Godkjent
          </button>
          <button
            className="nivaa-button nivaa-button--secondary"
            name="intent"
            type="submit"
            value="fail"
          >
            Ikke godkjent
          </button>
        </div>
      </form>
    </details>
  );
}

const deadlineFormat = new Intl.DateTimeFormat("nb-NO", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "Europe/Oslo",
});

function DeadlineForm({
  cell,
  deadline,
  enrollmentId,
  examTitle,
  studentName,
}: Readonly<{
  cell: ExamCell;
  deadline: string;
  enrollmentId: string;
  examTitle: string;
  studentName: string;
}>) {
  return (
    <details className={styles.register}>
      <summary>
        Frist {deadlineFormat.format(new Date(deadline))}
        <span className="nivaa-sr-only">
          , gi {studentName} ny frist på {examTitle}
        </span>
      </summary>
      <form action={grantExamDeadlineAction} className={styles.form}>
        <input name="enrollmentId" type="hidden" value={enrollmentId} />
        <input name="activityId" type="hidden" value={cell.activityId} />
        <label>
          <span>Ny frist</span>
          <input name="deadline" required type="date" />
        </label>
        <label>
          <span>Begrunnelse</span>
          <input
            maxLength={1000}
            minLength={3}
            name="reason"
            required
            type="text"
          />
        </label>
        <div className={styles.buttons}>
          <button className="nivaa-button nivaa-button--primary" type="submit">
            Lagre
          </button>
        </div>
      </form>
    </details>
  );
}

export default async function TeacherExamPage({ searchParams }: PageProps) {
  const [client, query] = await Promise.all([
    createSupabaseServerClient(),
    searchParams,
  ]);
  const access = await requireTeacherCourseScope(
    client,
    "/teacher/eksamen",
    query,
  );
  const notice = query.notice ? NOTICES[query.notice] : undefined;

  if (!access.run) {
    return (
      <main className={teacherStyles.page} id="main-content" tabIndex={-1}>
        <h1>Eksamen</h1>
        <p>Ingen kurs ennå.</p>
      </main>
    );
  }

  const overview = await loadExamOverview(client, access.run.id);
  const columns = overview.exams.length + (overview.hasPractice ? 1 : 0);

  return (
    <main className={styles.page} id="main-content" tabIndex={-1}>
      <h1 className={styles.title}>Eksamen</h1>

      {notice ? (
        <p
          className={styles.notice}
          data-error={notice.error}
          role={notice.error ? "alert" : "status"}
        >
          {notice.text}
        </p>
      ) : null}

      {columns === 0 ? (
        <p className={styles.empty}>Ingen eksamen på dette kurset.</p>
      ) : overview.rows.length === 0 ? (
        <p className={styles.empty}>Ingen deltakere ennå.</p>
      ) : (
        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th scope="col">Deltaker</th>
                {overview.hasPractice ? <th scope="col">Praksis</th> : null}
                {overview.exams.map((exam) => (
                  <th key={exam.id} scope="col">
                    {exam.title}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {overview.rows.map((row) => (
                <tr id={`rad-${row.enrollmentId}`} key={row.enrollmentId}>
                  <th scope="row">
                    <Link
                      href={withTeacherScope(
                        `/teacher/participants/${row.enrollmentId}`,
                        access.run?.id,
                      )}
                    >
                      {row.name}
                    </Link>
                  </th>
                  {row.practice ? (
                    <td>
                      <div className={styles.cell}>
                        <Link
                          aria-label={`Praksis for ${row.name}: ${row.practice.label}`}
                          href={row.practice.href}
                        >
                          {row.practice.tone === "neutral" ? (
                            "Åpne"
                          ) : (
                            <Status tone={row.practice.tone}>
                              {row.practice.label}
                            </Status>
                          )}
                        </Link>
                      </div>
                    </td>
                  ) : null}
                  {row.exams.map((cell, index) => {
                    const exam = overview.exams[index];
                    return (
                      <td key={cell.activityId}>
                        <div className={styles.cell}>
                          {cell.tone === "neutral" ? (
                            <span className="nivaa-sr-only">{cell.label}</span>
                          ) : (
                            <Status tone={cell.tone}>{cell.label}</Status>
                          )}
                          {cell.registerHere ? (
                            <RegisterForm
                              cell={cell}
                              enrollmentId={row.enrollmentId}
                              examTitle={exam?.title ?? "eksamen"}
                              studentName={row.name}
                            />
                          ) : cell.reviewHref ? (
                            <Link href={cell.reviewHref}>
                              {cell.label === "Til vurdering"
                                ? "Vurder"
                                : "Åpne"}
                            </Link>
                          ) : null}
                          {cell.attempt ? (
                            <small className={styles.comment}>
                              {cell.attempt}
                            </small>
                          ) : null}
                          {cell.deadline ? (
                            <DeadlineForm
                              cell={cell}
                              deadline={cell.deadline}
                              enrollmentId={row.enrollmentId}
                              examTitle={exam?.title ?? "eksamen"}
                              studentName={row.name}
                            />
                          ) : null}
                          {cell.comment && cell.tone === "error" ? (
                            <small className={styles.comment}>
                              {cell.comment}
                            </small>
                          ) : null}
                        </div>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </main>
  );
}
