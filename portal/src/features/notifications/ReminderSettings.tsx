"use client";

import { useActionState } from "react";

import { setReminderEmailsAction } from "./reminder-actions";
import styles from "./reminders.module.css";

/** Fast plass for valget: Hjelp-siden, som e-postene lenker til. */
export function ReminderSettings({ enabled }: Readonly<{ enabled: boolean }>) {
  const [state, action, pending] = useActionState(setReminderEmailsAction, {
    error: null,
  });
  return (
    <section
      aria-labelledby="varsler-title"
      className={styles.settings}
      id="varsler"
    >
      <h2 id="varsler-title">Påminnelser på e-post</h2>
      <p aria-live="polite">
        {enabled
          ? "På: du får e-post før frister og samlinger."
          : "Av: du får ikke e-post før frister og samlinger."}
      </p>
      <form action={action}>
        <button
          className="nivaa-button nivaa-button--secondary"
          disabled={pending}
          name="reminders"
          type="submit"
          value={enabled ? "off" : "on"}
        >
          {enabled ? "Skru av" : "Skru på"}
        </button>
      </form>
      {state.error ? <p role="alert">{state.error}</p> : null}
    </section>
  );
}
