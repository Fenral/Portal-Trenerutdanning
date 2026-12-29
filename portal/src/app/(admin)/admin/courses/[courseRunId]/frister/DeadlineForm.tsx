"use client";

import { useActionState } from "react";

import { Button } from "@/components/ui/Button";

import { saveDeadlinesAction } from "./actions";
import type { DeadlineRow } from "./data";
import styles from "./frister.module.css";

/** Fristene for forsøk 1, 2 og 3, for hele kurset eller for én deltaker. */
export function DeadlineForm({
  courseRunId,
  enrollmentId,
  rows,
}: Readonly<{
  courseRunId: string;
  enrollmentId: string | null;
  rows: readonly DeadlineRow[];
}>) {
  const [state, formAction, isPending] = useActionState(saveDeadlinesAction, {
    message: null,
  });

  return (
    <form action={formAction} className={styles.form}>
      <input name="courseRunId" type="hidden" value={courseRunId} />
      {enrollmentId ? (
        <input name="enrollmentId" type="hidden" value={enrollmentId} />
      ) : null}
      {rows.map((row) => (
        <fieldset className={styles.row} key={row.activityId}>
          <legend>{row.title}</legend>
          <input name="activityId" type="hidden" value={row.activityId} />
          {row.dates.map((date, index) => (
            <label key={index}>
              <span>Forsøk {index + 1}</span>
              <input
                defaultValue={date}
                name={`dates-${row.activityId}`}
                required
                type="date"
              />
            </label>
          ))}
        </fieldset>
      ))}
      {state.message ? (
        <p className={styles.error} role="alert">
          {state.message}
        </p>
      ) : null}
      <Button disabled={isPending} priority="primary" type="submit">
        Lagre
      </Button>
    </form>
  );
}
