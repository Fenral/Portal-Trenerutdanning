import Link from "next/link";

import { Status } from "@/components/ui/Status";
import { requireTeacherCourseScope } from "@/features/access/teacher-course";
import { withTeacherScope } from "@/features/access/teacher-scope";
import { EXAM_NOTICES } from "@/features/exams/exam-notices";
import { ExamResultForm } from "@/features/exams/ExamResultForm";
import {
  loadExamOverview,
  type ExamCell,
} from "@/features/exams/teacher-exams";
import { pageTitle } from "@/lib/brand";
import { createSupabaseServerClient } from "@/lib/supabase/server";

import teacherStyles from "../teacher.module.css";
import { grantExamDeadlineAction } from "./actions";
import styles from "./page.module.css";

export const metadata = {
  title: pageTitle("Eksamen"),
};

export const dynamic = "force-dynamic";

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
      {cell.attempt ? <small>{cell.attempt}</small> : null}
      <ExamResultForm
        activityId={cell.activityId}
        enrollmentId={enrollmentId}
        examTitle={examTitle}
        studentName={studentName}
      />
    </details>
  );
}

const deadlineFormat = new Intl.DateTimeFormat("nb-NO", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "Europe/Oslo",
});

/** Fristen de fleste i kolonnen har. Den står i overskriften, én gang. */
function sharedDeadline(cells: readonly (ExamCell | undefined)[]) {
  const counts = new Map<string, number>();
  for (const cell of cells) {
    if (!cell?.deadline) continue;
    counts.set(cell.deadline, (counts.get(cell.deadline) ?? 0) + 1);
  }
  return [...counts].sort((left, right) => right[1] - left[1])[0]?.[0] ?? null;
}

function DeadlineForm({
  cell,
  common,
  deadline,
  enrollmentId,
  examTitle,
  studentName,
}: Readonly<{
  cell: ExamCell;
  /** Deltakeren har samme frist som kolonnen. */
  common: boolean;
  deadline: string;
  enrollmentId: string;
  examTitle: string;
  studentName: string;
}>) {
  return (
    <details className={styles.register}>
      <summary>
        {common
          ? "Ny frist"
          : `Frist ${deadlineFormat.format(new Date(deadline))}`}
        <span className="nivaa-sr-only">
          , gi {studentName} ny frist på {examTitle}
        </span>
      </summary>
      {cell.attempt ? <small>{cell.attempt}</small> : null}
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
  const notice = query.notice ? EXAM_NOTICES[query.notice] : undefined;

  if (!access.run) {
    return (
      <main className={teacherStyles.page} id="main-content" tabIndex={-1}>
        <h1>Eksamen</h1>
        <p>Ingen kurs ennå.</p>
      </main>
    );
  }

  const overview = await loadExamOverview(client, access.run.id);
  const deadlines = overview.exams.map((_, index) =>
    sharedDeadline(overview.rows.map((row) => row.exams[index])),
  );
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
                {overview.exams.map((exam, index) => {
                  const deadline = deadlines[index];
                  return (
                    <th key={exam.id} scope="col">
                      {exam.title}
                      {deadline ? (
                        <small className={styles.columnDeadline}>
                          Frist {deadlineFormat.format(new Date(deadline))}
                        </small>
                      ) : null}
                    </th>
                  );
                })}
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
                          {/* Første forsøk er det vanlige og står ett klikk
                              inn. */}
                          {cell.attempt &&
                          !cell.attempt.startsWith("Forsøk 1 ") ? (
                            <small className={styles.comment}>
                              {cell.attempt}
                            </small>
                          ) : null}
                          {cell.deadline ? (
                            <DeadlineForm
                              cell={cell}
                              common={cell.deadline === deadlines[index]}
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
