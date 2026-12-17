import Link from "next/link";

import type { PracticeRosterItem } from "./plan-data";
import { formatHours, summarizePlan } from "./plan-model";

import styles from "./PracticeReport.module.css";

/** Kurslærerens oversikt: én rad per deltaker, med lenke til praksisrapporten. */
export function PracticeRoster({
  items,
}: Readonly<{ items: readonly PracticeRosterItem[] }>) {
  return (
    <table className={styles.table}>
      <thead>
        <tr>
          <th scope="col">Deltaker</th>
          <th className={styles.num} scope="col">
            Timer
          </th>
          <th className={styles.num} scope="col">
            Praksis
          </th>
          <th scope="col">Obligatoriske</th>
          <th scope="col">Valgfrie</th>
          <th scope="col">Status</th>
        </tr>
      </thead>
      <tbody>
        {items.map(({ enrollmentId, activityId, plan }) => {
          const summary = summarizePlan(plan);
          const toReview = plan.requirements.filter(
            (r) => r.status === "submitted",
          ).length;
          const returned = plan.requirements.filter(
            (r) => r.status === "revision_required",
          ).length;
          const state =
            toReview > 0
              ? "submitted"
              : summary.readyToSubmit
                ? "approved"
                : returned > 0
                  ? "revision_required"
                  : "in_progress";
          const label =
            toReview > 0
              ? `${toReview} til vurdering`
              : summary.readyToSubmit
                ? "Alt oppfylt"
                : returned > 0
                  ? `${returned} sendt tilbake`
                  : "Underveis";
          return (
            <tr
              data-state={toReview > 0 ? "submitted" : undefined}
              key={enrollmentId}
            >
              <th scope="row">
                <Link
                  href={`/teacher/practice/krav/${enrollmentId}/${activityId}`}
                >
                  {plan.studentName ?? "Deltaker"}
                </Link>
                {plan.supervisor ? (
                  <span className={styles.amountSub}>
                    Veileder {plan.supervisor.fullName}
                    {plan.supervisor.clubName
                      ? `, ${plan.supervisor.clubName}`
                      : ""}
                  </span>
                ) : null}
              </th>
              <td className={styles.num}>
                {formatHours(summary.totalMinutes)} av{" "}
                {formatHours(plan.requiredMinutes)}
              </td>
              <td className={styles.num}>
                {summary.minimum?.minMinutes
                  ? `${formatHours(summary.minimumCounted)} av ${formatHours(summary.minimum.minMinutes)}`
                  : "–"}
              </td>
              <td>
                {summary.mandatoryApproved} av {summary.mandatoryCount}
              </td>
              <td>
                {summary.electivesApproved} av {summary.electivesRequired}
              </td>
              <td>
                <span className={styles.pill} data-state={state}>
                  {label}
                </span>
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
