import Link from "next/link";
import type { ReactNode } from "react";

import { Status } from "@/components/ui/Status";

import type { ExamCell, ExamOverview, ExamOverviewRow } from "./teacher-exams";

import styles from "./ExamTable.module.css";

const deadlineFormat = new Intl.DateTimeFormat("nb-NO", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "Europe/Oslo",
});

export function examDeadlineLabel(deadline: string): string {
  return `Frist ${deadlineFormat.format(new Date(deadline))}`;
}

/** Fristen de fleste i kolonnen har. Den står i overskriften, én gang. */
function sharedDeadline(cells: readonly (ExamCell | undefined)[]) {
  const counts = new Map<string, number>();
  for (const cell of cells) {
    if (!cell?.deadline) continue;
    counts.set(cell.deadline, (counts.get(cell.deadline) ?? 0) + 1);
  }
  return [...counts].sort((left, right) => right[1] - left[1])[0]?.[0] ?? null;
}

/** Knappen i en tabellrad: lav på PC, 44 px på mobil. */
const ROW_BUTTON = {
  className: "ds-button",
  "data-color": "neutral",
  "data-density": "compact",
  "data-variant": "secondary",
} as const;

export type ExamCellContext = Readonly<{
  cell: ExamCell;
  row: ExamOverviewRow;
  examTitle: string;
  /** Deltakeren har samme frist som kolonnen. */
  commonDeadline: boolean;
}>;

/**
 * Eksamenene for kullet, én rad per deltaker. Kurslæreren ser resultatet;
 * administrator får i tillegg skjemaene gjennom `actions`.
 */
export function ExamTable({
  actions,
  overview,
  participantHref,
  practiceHref,
  submissionHref,
}: Readonly<{
  actions?: (context: ExamCellContext) => ReactNode;
  overview: ExamOverview;
  participantHref: (enrollmentId: string) => string;
  /** Uten adresse vises praksisen bare som status. */
  practiceHref?: (row: ExamOverviewRow) => string | null;
  submissionHref: (submissionId: string) => string;
}>) {
  const columns = overview.exams.length + (overview.hasPractice ? 1 : 0);
  if (columns === 0) {
    return <p className={styles.empty}>Ingen eksamen på dette kurset.</p>;
  }
  if (overview.rows.length === 0) {
    return <p className={styles.empty}>Ingen deltakere ennå.</p>;
  }
  const deadlines = overview.exams.map((_, index) =>
    sharedDeadline(overview.rows.map((row) => row.exams[index])),
  );

  return (
    <div className={styles.tableWrap}>
      <table className={`ds-table ${styles.table}`}>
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
                      {examDeadlineLabel(deadline)}
                    </small>
                  ) : null}
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody>
          {overview.rows.map((row) => {
            const practiceLink = practiceHref?.(row) ?? null;
            const practiceStatus =
              row.practice && row.practice.tone !== "neutral" ? (
                <Status tone={row.practice.tone}>{row.practice.label}</Status>
              ) : null;
            return (
              <tr
                className="nivaa-click-row"
                id={`rad-${row.enrollmentId}`}
                key={row.enrollmentId}
              >
                <th scope="row">
                  <Link
                    className="nivaa-click-link"
                    href={participantHref(row.enrollmentId)}
                  >
                    {row.name}
                  </Link>
                </th>
                {row.practice ? (
                  <td>
                    <div className={styles.cell}>
                      {practiceLink ? (
                        <Link
                          {...(practiceStatus
                            ? { className: styles.statusLink }
                            : ROW_BUTTON)}
                          aria-label={`Praksis for ${row.name}: ${row.practice.label}`}
                          href={practiceLink}
                        >
                          {practiceStatus ?? "Åpne"}
                        </Link>
                      ) : (
                        (practiceStatus ?? (
                          <span className="nivaa-sr-only">
                            {row.practice.label}
                          </span>
                        ))
                      )}
                    </div>
                  </td>
                ) : null}
                {row.exams.map((cell, index) => {
                  const examTitle = overview.exams[index]?.title ?? "eksamen";
                  const commonDeadline = cell.deadline === deadlines[index];
                  return (
                    <td key={cell.activityId}>
                      <div className={styles.cell}>
                        {cell.tone === "neutral" ? (
                          <span className="nivaa-sr-only">{cell.label}</span>
                        ) : (
                          <Status tone={cell.tone}>{cell.label}</Status>
                        )}
                        {cell.submissionId ? (
                          <Link
                            {...ROW_BUTTON}
                            aria-label={`Åpne ${examTitle} fra ${row.name}`}
                            href={submissionHref(cell.submissionId)}
                          >
                            {actions && cell.label === "Til vurdering"
                              ? "Vurder"
                              : "Åpne"}
                          </Link>
                        ) : null}
                        {/* Første forsøk er det vanlige og trenger ikke stå. */}
                        <span className={styles.notes}>
                          {cell.attempt &&
                          !cell.attempt.startsWith("Forsøk 1 ") ? (
                            <small className={styles.comment}>
                              {cell.attempt}
                            </small>
                          ) : null}
                          {!actions && cell.deadline && !commonDeadline ? (
                            <small className={styles.comment}>
                              {examDeadlineLabel(cell.deadline)}
                            </small>
                          ) : null}
                        </span>
                        {actions
                          ? actions({ cell, row, examTitle, commonDeadline })
                          : null}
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
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
