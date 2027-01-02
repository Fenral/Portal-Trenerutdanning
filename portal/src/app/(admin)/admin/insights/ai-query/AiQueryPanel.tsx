"use client";

import { SelectField } from "@/components/ui/Field";
import { Notice } from "@/components/ui/Notice";
import { useActionState } from "react";

import type { AdminQueryIntentName } from "@/features/admin-query/intents";
import { formatOsloDateTime } from "@/features/reporting/report-meta";

import { runAdminQueryAction, type AdminQueryState } from "./actions";
import styles from "./page.module.css";

export type CourseOption = Readonly<{ id: string; label: string }>;

const QUESTIONS: ReadonlyArray<
  Readonly<{
    intent: AdminQueryIntentName;
    label: string;
    needsCourse: boolean;
  }>
> = [
  {
    intent: "completed_count",
    label: "Fullført",
    needsCourse: true,
  },
  { intent: "cohort_average", label: "Snitt", needsCourse: true },
  {
    intent: "student_progress",
    label: "Progresjon",
    needsCourse: true,
  },
  {
    intent: "missing_assignments",
    label: "Eksamen",
    needsCourse: true,
  },
  {
    intent: "attendance_status",
    label: "Oppmøte",
    needsCourse: true,
  },
  {
    intent: "practice_status",
    label: "Praksis",
    needsCourse: true,
  },
  {
    intent: "t1_location_distribution",
    label: "Trener 1 per kurssted",
    needsCourse: false,
  },
];

export function AiQueryPanel({
  courses,
}: {
  courses: readonly CourseOption[];
}) {
  const [state, formAction, isPending] = useActionState<
    AdminQueryState,
    FormData
  >(runAdminQueryAction, { status: "idle" });

  return (
    <section aria-labelledby="ai-query-heading" className={styles.aiPanel}>
      <h2 className="nivaa-sr-only" id="ai-query-heading">
        Spør om kursdata
      </h2>

      <form action={formAction} className={styles.aiForm}>
        <SelectField
          fieldClassName={styles.courseField}
          label="Kurs"
          defaultValue={courses[0]?.id}
          id="ai-query-course"
          name="courseRunId"
        >
          {courses.map((course) => (
            <option key={course.id} value={course.id}>
              {course.label}
            </option>
          ))}
        </SelectField>

        <fieldset className={styles.questionSet}>
          <legend>Vis</legend>
          <div className={styles.questionButtons}>
            {QUESTIONS.map((question) => (
              <button
                className="ds-button"
                data-variant="secondary"
                disabled={isPending}
                key={question.intent}
                name="intent"
                type="submit"
                value={question.intent}
              >
                {question.label}
              </button>
            ))}
          </div>
        </fieldset>
      </form>

      <div aria-live="polite" className={styles.answerRegion}>
        {isPending ? <p className={styles.pending}>Henter svar …</p> : null}

        {!isPending && state.status === "error" ? (
          <Notice tone="danger">{state.message}</Notice>
        ) : null}

        {!isPending && state.status === "answered" ? (
          <article className={styles.answer}>
            <header className={styles.answerHeader}>
              <div>
                <h3>{state.answer.interpretedQuestion}</h3>
              </div>
            </header>

            <p className={styles.headline}>{state.answer.result.headline}</p>

            {state.answer.result.rows.length > 0 ? (
              <div
                // Navn kreves: en fokuserbar scroller uten navn annonseres
                // bare som «gruppe» naar man tabber inn i den.
                aria-label="Resultatrader"
                className={styles.tableScroll}
                role="region"
                tabIndex={0}
              >
                <table className="ds-table">
                  <thead>
                    <tr>
                      {state.answer.result.columns.map((column) => (
                        <th key={column} scope="col">
                          {column}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {state.answer.result.rows.map((row, rowIndex) => (
                      <tr key={rowIndex}>
                        {row.map((cell, cellIndex) => (
                          <td key={cellIndex}>{cell}</td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : null}
            <details className="ds-details">
              <summary>Om svaret</summary>
              <dl className={styles.answerMeta}>
                <div>
                  <dt>Aktive filtre</dt>
                  <dd>{state.answer.activeFilters.join(" · ")}</dd>
                </div>
                <div>
                  <dt>Definisjon:</dt>
                  <dd>
                    {state.answer.formula} (versjon{" "}
                    {state.answer.formulaVersion})
                  </dd>
                </div>
                <div>
                  <dt>Kilde</dt>
                  <dd>
                    {state.answer.definitionLabel} · hentet{" "}
                    {formatOsloDateTime(state.answer.sourceTimestamp)}
                  </dd>
                </div>
                <div>
                  <dt>Antall deltakere</dt>
                  <dd>{state.answer.participantCount}</dd>
                </div>
              </dl>
            </details>
          </article>
        ) : null}
      </div>
    </section>
  );
}
