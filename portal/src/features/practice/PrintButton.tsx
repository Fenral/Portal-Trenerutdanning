"use client";

import styles from "./PracticeReport.module.css";

export function PrintButton() {
  return (
    <button
      className={`ds-button ${styles.print}`}
      data-variant="secondary"
      onClick={() => window.print()}
      type="button"
    >
      Skriv ut
    </button>
  );
}
