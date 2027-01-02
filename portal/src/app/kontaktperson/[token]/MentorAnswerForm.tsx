"use client";

import { TextField, TextareaField } from "@/components/ui/Field";
import { useActionState } from "react";

import { answerPracticeAction } from "./actions";
import styles from "./page.module.css";

export function MentorAnswerForm({
  mentorName,
  token,
}: Readonly<{ mentorName: string; token: string }>) {
  const [state, action, pending] = useActionState(answerPracticeAction, null);

  return (
    <form action={action} className={styles.form}>
      <input name="token" type="hidden" value={token} />
      <TextareaField
        fieldClassName={styles.field}
        label="Kommentar"
        hint="Må fylles ut hvis du ikke godkjenner."
        aria-describedby="kommentar-hjelp"
        defaultValue={state?.values.comment}
        maxLength={2000}
        name="comment"
        rows={4}
      />
      <TextField
        fieldClassName={styles.field}
        label="Ditt navn"
        autoComplete="name"
        defaultValue={state?.values.mentorName ?? mentorName}
        maxLength={120}
        minLength={2}
        name="mentorName"
        required
      />
      {state ? (
        <p className="ds-validation-message" role="alert">
          {state.message}
        </p>
      ) : null}
      <div className={styles.answers}>
        <button
          className="ds-button"
          data-variant="primary"
          disabled={pending}
          name="answer"
          type="submit"
          value="approve"
        >
          Jeg godkjenner
        </button>
        <button
          className="ds-button"
          data-variant="secondary"
          disabled={pending}
          name="answer"
          type="submit"
          value="decline"
        >
          Jeg godkjenner ikke
        </button>
      </div>
    </form>
  );
}
