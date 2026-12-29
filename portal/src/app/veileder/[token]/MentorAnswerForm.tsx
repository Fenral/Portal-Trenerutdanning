"use client";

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
      <label className={styles.field}>
        <span>Kommentar</span>
        <textarea
          aria-describedby="kommentar-hjelp"
          defaultValue={state?.values.comment}
          maxLength={2000}
          name="comment"
          rows={4}
        />
        <small className={styles.help} id="kommentar-hjelp">
          Må fylles ut hvis du ikke godkjenner.
        </small>
      </label>
      <label className={styles.field}>
        <span>Ditt navn</span>
        <input
          autoComplete="name"
          defaultValue={state?.values.mentorName ?? mentorName}
          maxLength={120}
          minLength={2}
          name="mentorName"
          required
        />
      </label>
      {state ? (
        <p className={styles.error} role="alert">
          {state.message}
        </p>
      ) : null}
      <div className={styles.answers}>
        <button
          className="nivaa-button nivaa-button--primary"
          disabled={pending}
          name="answer"
          type="submit"
          value="approve"
        >
          Jeg godkjenner
        </button>
        <button
          className="nivaa-button nivaa-button--secondary"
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
