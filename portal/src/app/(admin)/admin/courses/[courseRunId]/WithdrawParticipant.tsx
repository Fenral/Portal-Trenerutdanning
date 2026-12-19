"use client";

import { useId, useRef } from "react";
import { useFormStatus } from "react-dom";

import { Button } from "@/components/ui/Button";

import { withdrawEnrollmentAction } from "./actions";
import styles from "./page.module.css";

function ConfirmButton() {
  const { pending } = useFormStatus();
  return (
    <Button
      aria-busy={pending}
      disabled={pending}
      priority="primary"
      type="submit"
    >
      {pending ? "Trekker …" : "Trekk deltaker"}
    </Button>
  );
}

/**
 * Å trekke en deltaker fjerner tilgangen til kurset, så handlingen ligger bak
 * en bekreftelse i stedet for et skjema på hver rad. Begrunnelsen er påkrevd
 * både her og i databasefunksjonen (ENROLLMENT_REASON_REQUIRED).
 */
export function WithdrawParticipant({
  courseRunId,
  enrollmentId,
  name,
}: Readonly<{ courseRunId: string; enrollmentId: string; name: string }>) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const id = useId();
  const titleId = `${id}-title`;
  const reasonId = `${id}-reason`;

  return (
    <>
      <Button
        aria-haspopup="dialog"
        className={styles.rowAction}
        onClick={() => dialogRef.current?.showModal()}
        priority="quiet"
      >
        Trekk<span className="nivaa-sr-only"> {name} fra kurset</span>
      </Button>
      <dialog
        aria-labelledby={titleId}
        className={styles.dialog}
        onClose={() => formRef.current?.reset()}
        ref={dialogRef}
      >
        <form action={withdrawEnrollmentAction} ref={formRef}>
          <h2 id={titleId}>Trekke {name} fra kurset?</h2>
          <p>
            Deltakeren mister tilgangen til kurset. Du kan angre med «Gjenåpne»
            etterpå, og fristene blir stående som de er.
          </p>
          <input name="courseRunId" type="hidden" value={courseRunId} />
          <input name="enrollmentId" type="hidden" value={enrollmentId} />
          <label htmlFor={reasonId}>Begrunnelse for å trekke {name}</label>
          <textarea
            className={styles.reasonInput}
            id={reasonId}
            name="reason"
            required
            rows={3}
          />
          <div className={styles.dialogActions}>
            <Button onClick={() => dialogRef.current?.close()} priority="quiet">
              Avbryt
            </Button>
            <ConfirmButton />
          </div>
        </form>
      </dialog>
    </>
  );
}
