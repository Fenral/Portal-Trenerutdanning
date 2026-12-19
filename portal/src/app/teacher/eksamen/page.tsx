import Link from "next/link";

import { Status } from "@/components/ui/Status";
import { requireTeacherCourseScope } from "@/features/access/teacher-course";
import {
  loadExamOverview,
  type ExamCell,
} from "@/features/exams/teacher-exams";
import { pageTitle } from "@/lib/brand";
import { createSupabaseServerClient } from "@/lib/supabase/server";

import teacherStyles from "../teacher.module.css";
import { recordExamResultAction } from "./actions";
import styles from "./page.module.css";

export const metadata = {
  title: pageTitle("Eksamen og praksis"),
};

export const dynamic = "force-dynamic";

const NOTICES: Readonly<Record<string, { text: string; error: boolean }>> = {
  passed: { text: "Registrert som godkjent.", error: false },
  failed: { text: "Registrert som ikke godkjent.", error: false },
  comment: {
    text: "Skriv en begrunnelse når eksamenen ikke er godkjent.",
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
            Begrunnelse <small>(må fylles ut ved ikke godkjent)</small>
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
        <h1>Eksamen og praksis</h1>
        <p>Du har ikke noe kurs å følge opp ennå.</p>
      </main>
    );
  }

  const overview = await loadExamOverview(client, access.run.id);
  const columns = overview.exams.length + (overview.hasPractice ? 1 : 0);

  return (
    <main className={styles.page} id="main-content" tabIndex={-1}>
      <header className={styles.hero}>
        <p className="nivaa-eyebrow">{access.run.title}</p>
        <h1>Eksamen og praksis</h1>
        <p>
          Godkjent eller ikke godkjent per deltaker. Eksamener med innlevering
          vurderer du på innleveringen; DAT og andre eksamener uten innlevering
          registrerer du her.
        </p>
      </header>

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
        <p className={styles.empty}>
          Kurset har verken eksamen eller praksis i læringsløpet.
        </p>
      ) : overview.rows.length === 0 ? (
        <p className={styles.empty}>Ingen deltakere er meldt på kurset.</p>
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
                    {exam.registerHere ? (
                      <small>Registreres av kurslærer</small>
                    ) : null}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {overview.rows.map((row) => (
                <tr id={`rad-${row.enrollmentId}`} key={row.enrollmentId}>
                  <th scope="row">{row.name}</th>
                  {row.practice ? (
                    <td>
                      <div className={styles.cell}>
                        <Status tone={row.practice.tone}>
                          {row.practice.label}
                        </Status>
                        <Link href={row.practice.href}>Praksisrapport</Link>
                      </div>
                    </td>
                  ) : null}
                  {row.exams.map((cell, index) => {
                    const exam = overview.exams[index];
                    return (
                      <td key={cell.activityId}>
                        <div className={styles.cell}>
                          <Status tone={cell.tone}>{cell.label}</Status>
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
                                : "Se innlevering"}
                            </Link>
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
