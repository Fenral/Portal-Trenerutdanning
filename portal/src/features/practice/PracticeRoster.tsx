import Link from "next/link";

import { Status, type StatusTone } from "@/components/ui/Status";

import type { PracticeRosterItem } from "./plan-data";
import { formatHours, summarizePlan } from "./plan-model";
import {
  practiceStage,
  practiceStageLabels,
  type PracticeStage,
} from "./supervisor-link";

import styles from "./PracticeReport.module.css";

export const practiceStageTones: Readonly<Record<PracticeStage, StatusTone>> = {
  approved: "success",
  with_mentor: "info",
  waiting_admin: "info",
  declined: "warning",
  ready: "neutral",
  open: "neutral",
};

/**
 * Oversikten til kurslærer og administrator: én rad per deltaker, med mentoren
 * og hvor praksisen står. Raden åpner praksisrapporten.
 */
export function PracticeRoster({
  hrefFor,
  items,
}: Readonly<{
  hrefFor: (item: PracticeRosterItem) => string;
  items: readonly PracticeRosterItem[];
}>) {
  return (
    <div className={styles.rosterWrap}>
      <table className={`ds-table ${styles.table}`}>
        <thead>
          <tr>
            <th scope="col">Deltaker</th>
            <th className={styles.num} scope="col">
              Timer
            </th>
            <th scope="col">Kontaktperson</th>
            <th scope="col">Status</th>
          </tr>
        </thead>
        <tbody>
          {items.map((item) => {
            const { plan, status } = item;
            const summary = summarizePlan(plan);
            const stage = practiceStage({
              submissionStatus: plan.submissionStatus,
              signoffPending: status.signoffPending,
              ready: summary.readyToSubmit,
            });
            return (
              <tr className="nivaa-click-row" key={item.enrollmentId}>
                <th scope="row">
                  <Link className="nivaa-click-link" href={hrefFor(item)}>
                    {plan.studentName ?? "Deltaker"}
                  </Link>
                </th>
                <td className={styles.num}>
                  {formatHours(summary.totalMinutes)} av{" "}
                  {formatHours(plan.requiredMinutes)}
                </td>
                <td>
                  {status.mentor ? (
                    <>
                      {status.mentor.fullName}
                      {status.mentor.email ? null : (
                        <span className={styles.amountSub}>E-post mangler</span>
                      )}
                    </>
                  ) : (
                    <span className="nivaa-sr-only">Mangler</span>
                  )}
                </td>
                <td>
                  {stage === "open" ? null : (
                    <Status tone={practiceStageTones[stage]}>
                      {practiceStageLabels[stage]}
                    </Status>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
