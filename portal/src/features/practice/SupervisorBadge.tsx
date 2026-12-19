import {
  confirmationBadge,
  confirmationScope,
  entriesAfterConfirmation,
  type SupervisorConfirmation,
} from "./supervisor-link";

import styles from "./SupervisorPanel.module.css";

/** «Bekreftet av veileder …» ved kravene kurslæreren vurderer. */
export function SupervisorBadge({
  confirmation,
  entryCount,
}: Readonly<{ confirmation: SupervisorConfirmation; entryCount: number }>) {
  const newEntries = entriesAfterConfirmation(confirmation, entryCount);
  return (
    <div className={styles.confirmation}>
      <p className={styles.badge}>
        <svg aria-hidden="true" viewBox="0 0 20 20">
          <path d="M4.5 10.2 8 13.5 15.5 5.8" />
        </svg>
        {confirmationBadge(confirmation)}
      </p>
      <p className={styles.meta}>
        {confirmationScope(confirmation)}.
        {newEntries > 0
          ? ` ${newEntries === 1 ? "1 økt" : `${newEntries} økter`} er ført etter bekreftelsen.`
          : ""}
      </p>
    </div>
  );
}
