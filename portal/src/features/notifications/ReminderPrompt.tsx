"use client";

import { useActionState } from "react";

import { setReminderEmailsAction } from "./reminder-actions";
import styles from "./reminders.module.css";

/** Første gang på Hjem: studenten velger om påminnelser på e-post. */
export function ReminderPrompt() {
  const [state, action, pending] = useActionState(setReminderEmailsAction, {
    error: null,
  });
  return (
    <section aria-labelledby="reminder-title" className={styles.prompt}>
      <h2 id="reminder-title">E-post før frister og samlinger?</h2>
      <form action={action} className={styles.buttons}>
        <button
          className="nivaa-button nivaa-button--secondary"
          disabled={pending}
          name="reminders"
          type="submit"
          value="on"
        >
          Ja
        </button>
        <button
          className="nivaa-button nivaa-button--secondary"
          disabled={pending}
          name="reminders"
          type="submit"
          value="off"
        >
          Nei
        </button>
      </form>
      {state.error ? <p role="alert">{state.error}</p> : null}
    </section>
  );
}
