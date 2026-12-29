"use client";

import { useActionState, useState } from "react";

import { Button } from "@/components/ui/Button";
import fieldStyles from "@/features/courses/CourseRunFields.module.css";
import type { SessionDraft } from "@/features/courses/season";

import {
  cancelSessionAction,
  saveSessionAction,
  type SessionFormState,
} from "./actions";
import styles from "./samlinger.module.css";

const initialState: SessionFormState = { message: null };

export function SessionForm({
  courseRunId,
  sessionId,
  initialDraft,
}: Readonly<{
  courseRunId: string;
  sessionId?: string;
  initialDraft: SessionDraft;
}>) {
  const [draft, setDraft] = useState(initialDraft);
  const [state, formAction, pending] = useActionState(
    saveSessionAction,
    initialState,
  );
  const id = (name: string) => `${sessionId ?? "ny"}-${name}`;
  const change = (patch: Partial<SessionDraft>) =>
    setDraft((current) => ({ ...current, ...patch }));

  /** Flyttes startdagen, flyttes sluttdagen like langt. */
  function changeStart(startsOn: string) {
    const days =
      (Date.parse(draft.endsOn) - Date.parse(draft.startsOn)) / 86_400_000;
    const start = Date.parse(startsOn);
    change({
      startsOn,
      endsOn: Number.isNaN(start)
        ? draft.endsOn
        : new Date(start + (Number.isNaN(days) ? 0 : days) * 86_400_000)
            .toISOString()
            .slice(0, 10),
    });
  }

  return (
    <form
      action={formAction}
      className={`${fieldStyles.fields} ${styles.form}`}
    >
      <input name="courseRunId" type="hidden" value={courseRunId} />
      <input name="sessionId" type="hidden" value={sessionId ?? ""} />
      <input name="session" type="hidden" value={JSON.stringify(draft)} />
      {state.message ? (
        <p className={styles.error} role="alert">
          {state.message}
        </p>
      ) : null}
      <div className={fieldStyles.sessionGrid}>
        <label className={styles.full} htmlFor={id("title")}>
          Tittel
          <input
            id={id("title")}
            maxLength={120}
            onChange={(event) => change({ title: event.target.value })}
            required
            value={draft.title}
          />
        </label>
        <label htmlFor={id("starts-on")}>
          Fra
          <input
            id={id("starts-on")}
            onChange={(event) => changeStart(event.target.value)}
            required
            type="date"
            value={draft.startsOn}
          />
        </label>
        <label htmlFor={id("starts-at")}>
          Fra kl.
          <input
            id={id("starts-at")}
            onChange={(event) => change({ startsAt: event.target.value })}
            required
            type="time"
            value={draft.startsAt}
          />
        </label>
        <label htmlFor={id("ends-on")}>
          Til
          <input
            id={id("ends-on")}
            min={draft.startsOn || undefined}
            onChange={(event) => change({ endsOn: event.target.value })}
            required
            type="date"
            value={draft.endsOn}
          />
        </label>
        <label htmlFor={id("ends-at")}>
          Til kl.
          <input
            id={id("ends-at")}
            onChange={(event) => change({ endsAt: event.target.value })}
            required
            type="time"
            value={draft.endsAt}
          />
        </label>
        <label htmlFor={id("location")}>
          Sted
          <input
            id={id("location")}
            maxLength={160}
            onChange={(event) => change({ location: event.target.value })}
            value={draft.location}
          />
        </label>
        <label htmlFor={id("contact")}>
          Kontakt i klubben
          <input
            id={id("contact")}
            maxLength={200}
            onChange={(event) => change({ contact: event.target.value })}
            placeholder="Navn og telefon"
            value={draft.contact}
          />
        </label>
        <label htmlFor={id("type")}>
          Type
          <select
            id={id("type")}
            onChange={(event) => {
              const type =
                event.target.value === "youth_drive"
                  ? "youth_drive"
                  : "regular";
              change({ type, required: type === "regular" });
            }}
            value={draft.type}
          >
            <option value="regular">Samling eller webinar</option>
            <option value="youth_drive">Ungdomsdriven</option>
          </select>
        </label>
        <label className={fieldStyles.checkbox}>
          <input
            checked={draft.required}
            onChange={(event) => change({ required: event.target.checked })}
            type="checkbox"
          />
          Obligatorisk
        </label>
      </div>
      <div>
        <Button disabled={pending} priority="primary" type="submit">
          {pending ? "Lagrer …" : sessionId ? "Lagre" : "Legg til"}
        </Button>
      </div>
    </form>
  );
}

export function CancelSessionForm({
  courseRunId,
  sessionId,
  title,
}: Readonly<{ courseRunId: string; sessionId: string; title: string }>) {
  const [reason, setReason] = useState("");
  const [state, formAction, pending] = useActionState(
    cancelSessionAction,
    initialState,
  );

  return (
    <details className={styles.cancel}>
      <summary>
        Avlys<span className="nivaa-sr-only"> {title}</span>
      </summary>
      <form action={formAction}>
        <input name="courseRunId" type="hidden" value={courseRunId} />
        <input name="sessionId" type="hidden" value={sessionId} />
        <p>
          Samlingen fjernes med program og oppmøte, og kan ikke hentes tilbake.
          Deltakerne får beskjed på tavla.
        </p>
        {state.message ? (
          <p className={styles.error} role="alert">
            {state.message}
          </p>
        ) : null}
        <label htmlFor={`${sessionId}-reason`}>
          Beskjed til deltakerne (valgfritt)
        </label>
        <textarea
          id={`${sessionId}-reason`}
          maxLength={500}
          name="reason"
          onChange={(event) => setReason(event.target.value)}
          rows={3}
          value={reason}
        />
        <Button disabled={pending} priority="secondary" type="submit">
          {pending ? "Avlyser …" : "Avlys samlingen"}
        </Button>
      </form>
    </details>
  );
}
