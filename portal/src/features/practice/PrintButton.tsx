"use client";

import styles from "./PracticeReport.module.css";

export function PrintButton() {
  return (
    <button
      className={`nivaa-button nivaa-button--secondary ${styles.print}`}
      onClick={() => window.print()}
      type="button"
    >
      Skriv ut eller lagre som PDF
    </button>
  );
}
