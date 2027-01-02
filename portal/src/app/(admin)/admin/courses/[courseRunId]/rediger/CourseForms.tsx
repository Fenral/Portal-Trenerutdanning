"use client";

import { useActionState } from "react";

import { Button } from "@/components/ui/Button";
import { ChoiceField, TextareaField, TextField } from "@/components/ui/Field";
import { Notice } from "@/components/ui/Notice";

import { cancelCourseAction, saveCourseAction } from "./actions";
import styles from "./rediger.module.css";

export function CourseForm({
  courseRunId,
  location,
  locationRequired,
  locations,
  title,
}: Readonly<{
  courseRunId: string;
  location: string;
  locationRequired: boolean;
  /** Stedene kurs har vært holdt på; forslag mens du skriver. */
  locations: readonly string[];
  title: string;
}>) {
  const [state, action, pending] = useActionState(saveCourseAction, {
    message: null,
    title,
    location,
  });
  return (
    <form action={action} className={styles.form}>
      <input name="courseRunId" type="hidden" value={courseRunId} />
      <TextField
        defaultValue={state.title}
        key={`title-${state.title}`}
        label="Navn"
        maxLength={120}
        name="title"
        required
      />
      <TextField
        autoComplete="off"
        defaultValue={state.location}
        hint="Endrer du stedet, får deltakerne beskjed."
        key={`location-${state.location}`}
        label="Kurssted"
        list="kurssteder"
        maxLength={120}
        name="location"
        required={locationRequired}
      />
      <datalist id="kurssteder">
        {locations.map((name) => (
          <option key={name} value={name} />
        ))}
      </datalist>
      {state.message ? <Notice tone="danger">{state.message}</Notice> : null}
      <Button disabled={pending} priority="primary" type="submit">
        Lagre
      </Button>
    </form>
  );
}

/** Avlysning kan ikke angres og sender e-post, så den krever et kryss. */
export function CancelCourse({
  courseRunId,
  participants,
}: Readonly<{
  courseRunId: string;
  /** Ferdig formulert, f.eks. «12 deltakere». */
  participants: string;
}>) {
  const [state, action, pending] = useActionState(cancelCourseAction, {
    message: null,
  });
  return (
    <details className="ds-details" open={state.message ? true : undefined}>
      <summary>
        <h2>Avlys kurset</h2>
      </summary>
      <form action={action} className={styles.form}>
        <input name="courseRunId" type="hidden" value={courseRunId} />
        <p>
          {participants} og kurslærerne får e-post om at kurset er avlyst.
          Deltakerne merkes som sluttet, men beholder alt de har gjort, og kan
          hentes opp på et annet kurs. Det kan ikke angres.
        </p>
        <TextareaField
          defaultValue={state.reason}
          hint="Står i e-posten."
          key={state.reason}
          label="Begrunnelse (valgfri)"
          maxLength={500}
          name="reason"
          rows={3}
        />
        <ChoiceField name="confirm" required value="yes">
          Jeg vil avlyse hele kurset
        </ChoiceField>
        {state.message ? <Notice tone="danger">{state.message}</Notice> : null}
        <Button disabled={pending} type="submit">
          Avlys
        </Button>
      </form>
    </details>
  );
}
