import { TextareaField } from "@/components/ui/Field";
import { recordExamResultAction } from "./actions";

import styles from "./ExamResultForm.module.css";

/** Bestått eller ikke bestått for eksamener uten innlevering (DAT). */
export function ExamResultForm({
  activityId,
  courseRunId,
  enrollmentId,
  examTitle,
  studentName,
}: Readonly<{
  activityId: string;
  courseRunId: string;
  enrollmentId: string;
  examTitle: string;
  studentName: string;
}>) {
  return (
    <form action={recordExamResultAction} className={styles.form}>
      <input name="courseRunId" type="hidden" value={courseRunId} />
      <input name="enrollmentId" type="hidden" value={enrollmentId} />
      <input name="activityId" type="hidden" value={activityId} />
      <TextareaField
        label={
          <>
            Begrunnelse <small>(ved ikke bestått)</small>
          </>
        }
        aria-label={`Begrunnelse for ${examTitle}, ${studentName}`}
        maxLength={2000}
        name="comment"
        rows={2}
      />
      <div className={styles.buttons}>
        <button
          className="ds-button"
          data-variant="secondary"
          name="intent"
          type="submit"
          value="pass"
        >
          Bestått
        </button>
        <button
          className="ds-button"
          data-variant="secondary"
          name="intent"
          type="submit"
          value="fail"
        >
          Ikke bestått
        </button>
      </div>
    </form>
  );
}
