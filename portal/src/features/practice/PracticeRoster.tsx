import Link from "next/link";

import { Status, type StatusTone } from "@/components/ui/Status";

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

          <th scope="col">Obligatorisk</th>
          <th scope="col">Valgfritt</th>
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
          const tone: StatusTone =
            toReview > 0
              ? "info"
              : summary.readyToSubmit
                ? "success"
                : returned > 0
                  ? "warning"
                  : "neutral";
          const label =
            toReview > 0
              ? `${toReview} til vurdering`
              : summary.readyToSubmit
                ? "Alt oppfylt"
                : returned > 0
                  ? `${returned} sendt tilbake`
                  : null;
          return (
            <tr
              data-state={toReview > 0 ? "submitted" : undefined}
              key={enrollmentId}
            >
              <th scope="row">
                <Link
                  className={styles.rowLink}
                  href={`/teacher/practice/krav/${enrollmentId}/${activityId}`}
                >
                  {plan.studentName ?? "Deltaker"}
                </Link>
              </th>
              <td className={styles.num}>
                {formatHours(summary.totalMinutes)} av{" "}
                {formatHours(plan.requiredMinutes)}
              </td>

              <td>
                {summary.mandatoryApproved} av {summary.mandatoryCount}
              </td>
              <td>
                {summary.electivesApproved} av {summary.electivesRequired}
              </td>
              <td>{label ? <Status tone={tone}>{label}</Status> : null}</td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
