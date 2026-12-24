import { recordExamResultAction } from "@/app/teacher/eksamen/actions";

import styles from "./ExamResultForm.module.css";

/** Godkjent eller ikke godkjent for eksamener uten innlevering (DAT). */
export function ExamResultForm({
  activityId,
  enrollmentId,
  examTitle,
  returnTo,
  studentName,
}: Readonly<{
  activityId: string;
  enrollmentId: string;
  examTitle: string;
  /** Hvor kurslæreren havner etterpå; eksamenssiden når feltet mangler. */
  returnTo?: "participants";
  studentName: string;
}>) {
  return (
    <form action={recordExamResultAction} className={styles.form}>
      <input name="enrollmentId" type="hidden" value={enrollmentId} />
      <input name="activityId" type="hidden" value={activityId} />
      {returnTo ? (
        <input name="returnTo" type="hidden" value={returnTo} />
      ) : null}
      <label>
        <span>
          Begrunnelse <small>(ved ikke godkjent)</small>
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
          className="nivaa-button nivaa-button--secondary"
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
  );
}
