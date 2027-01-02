"use client";

import { TextField } from "@/components/ui/Field";
import { Notice } from "@/components/ui/Notice";
import { useActionState, useState } from "react";

import {
  saveSupervisorAction,
  type SupervisorFormState,
} from "./supervisor-actions";
import type { Mentor } from "./supervisor-link";

import styles from "./SupervisorPanel.module.css";

/**
 * Mentoren i klubben: navn og kontaktinfo. Deltakeren kan fylle inn en mentor
 * som mangler, men ikke bytte ut den som skal godkjenne. Det gjør kurslærer
 * eller administrator (canReplace).
 */
export function SupervisorPanel({
  activityId,
  canReplace = false,
  enrollmentId,
  mentor,
  signoffPending = false,
}: Readonly<{
  activityId: string;
  canReplace?: boolean;
  enrollmentId: string;
  mentor: Mentor | null;
  /** Praksisen ligger hos mentoren nå. */
  signoffPending?: boolean;
}>) {
  const [state, saveAction, saving] = useActionState(
    saveSupervisorAction,
    null,
  );
  const [editing, setEditing] = useState(false);
  // En feil holder skjemaet åpent til brukeren retter den eller avbryter.
  const [dismissed, setDismissed] = useState<SupervisorFormState>(null);
  const failed = state !== null && !state.ok && state !== dismissed;
  const showForm = editing || saving || failed;
  const complete = Boolean(mentor?.email);
  // Navnet fra påmeldinga står fast for deltakeren; bare e-posten mangler.
  const nameLocked = Boolean(mentor) && !canReplace;

  if (!showForm) {
    return (
      <div className={styles.panel} data-guide="kontaktperson">
        <div className={styles.person}>
          {mentor ? (
            <>
              <strong>{mentor.fullName}</strong>
              {mentor.email ? (
                <a href={`mailto:${mentor.email}`}>{mentor.email}</a>
              ) : (
                <span>E-post mangler</span>
              )}
              {canReplace && mentor.addedByStudent ? (
                <span>Ført opp av deltakeren</span>
              ) : null}
            </>
          ) : null}
          {canReplace || !complete ? (
            <button
              className="ds-button"
              data-variant="secondary"
              onClick={() => setEditing(true)}
              type="button"
            >
              {complete ? (
                <>
                  Endre<span className="nivaa-sr-only"> kontaktperson</span>
                </>
              ) : mentor ? (
                <>
                  Legg til<span className="nivaa-sr-only"> e-post</span>
                </>
              ) : (
                <>
                  Legg til<span className="nivaa-sr-only"> kontaktperson</span>
                </>
              )}
            </button>
          ) : null}
        </div>
        {state?.ok ? (
          <Notice tone="success">
            {state.message}
            {state.demoUrl ? (
              <>
                {" "}
                Demo uten e-post:{" "}
                <a href={state.demoUrl}>åpne kontaktpersonens side</a>
              </>
            ) : null}
          </Notice>
        ) : null}
      </div>
    );
  }

  return (
    <div className={styles.panel} data-guide="kontaktperson">
      <form
        action={saveAction}
        className={styles.form}
        onSubmit={() => setEditing(false)}
      >
        <input name="enrollmentId" type="hidden" value={enrollmentId} />
        <input name="activityId" type="hidden" value={activityId} />
        {signoffPending ? (
          <p className={styles.hint}>
            Bytter du kontaktperson, får den nye praksisen til godkjenning.
          </p>
        ) : null}
        <TextField
          label="Navn"
          aria-invalid={state?.field === "fullName" || undefined}
          autoComplete="off"
          defaultValue={state?.values?.fullName ?? mentor?.fullName}
          maxLength={120}
          name="fullName"
          readOnly={nameLocked}
          required
        />
        <TextField
          label="E-post"
          aria-invalid={state?.field === "email" || undefined}
          autoComplete="off"
          defaultValue={state?.values?.email ?? mentor?.email ?? undefined}
          inputMode="email"
          maxLength={254}
          name="email"
          required
          type="email"
        />
        {failed && state ? (
          <p className="ds-validation-message" role="alert">
            {state.message}
          </p>
        ) : null}
        <div className={styles.actions}>
          <button
            className="ds-button"
            data-variant="secondary"
            disabled={saving}
            type="submit"
          >
            {saving ? "Lagrer …" : "Lagre"}
          </button>
          <button
            className="ds-button"
            data-variant="tertiary"
            onClick={() => {
              setEditing(false);
              setDismissed(state);
            }}
            type="button"
          >
            Avbryt
          </button>
        </div>
      </form>
    </div>
  );
}
