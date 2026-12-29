import { decisionLabel, type PracticeDecision } from "./supervisor-link";

import styles from "./SupervisorPanel.module.css";

/** Svaret på praksisen: hvem, når og det de skrev. */
export function PracticeDecisionNote({
  decision,
}: Readonly<{ decision: PracticeDecision }>) {
  return (
    <div
      className={styles.confirmation}
      data-approved={decision.approved ? "true" : "false"}
    >
      <p className={styles.badge}>
        <svg aria-hidden="true" viewBox="0 0 20 20">
          <path
            d={
              decision.approved ? "M4.5 10.2 8 13.5 15.5 5.8" : "M10 5v6m0 3v.5"
            }
          />
        </svg>
        {decisionLabel(decision)}
      </p>
      {decision.comment ? (
        <blockquote className={styles.comment}>{decision.comment}</blockquote>
      ) : null}
    </div>
  );
}
