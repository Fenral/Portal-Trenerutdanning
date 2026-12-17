"use client";

import { useActionState } from "react";

import {
  addAttestorAction,
  removeAttestorAction,
} from "@/app/student/practice/actions";

import { countLabel } from "@/lib/plural";

import type { PracticeAttestor } from "./attestor-data";

import styles from "./PracticeAttestors.module.css";

/**
 * Attestanter per praksisøkt. Ingen underskrift — kurslæreren kontakter
 * attestanten selv ved behov, så navn, mobil og e-post er nok.
 */
export function PracticeAttestors({
  attestors,
  courseRunId,
  enrollmentId,
  practiceEntryId,
}: Readonly<{
  attestors: readonly PracticeAttestor[];
  courseRunId: string;
  enrollmentId: string;
  practiceEntryId: string;
}>) {
  // Hver økt har sin egen handlingstilstand. Tidligere kom feilen tilbake via
  // URL-en og traff derfor ALLE økter samtidig: alle skjema sprang opp, og
  // autofocus hoppet til feil skjema.
  const [fieldError, formAction] = useActionState(addAttestorAction, null);
  const errorId = `attestor-feil-${practiceEntryId}`;
  // Seksjonen står åpen når nettopp denne økta har en feil, ellers ville
  // studenten blitt sendt tilbake til et lukket skjema uten å se hva som gikk
  // galt — og uten det de allerede hadde skrevet.
  return (
    <details
      className={styles.wrapper}
      id={`attestanter-${practiceEntryId}`}
      open={Boolean(fieldError)}
    >
      <summary>
        Attestanter
        <span className={styles.count}>
          {attestors.length === 0
            ? "ingen ført"
            : countLabel(attestors.length, "ført", "førte")}
        </span>
      </summary>

      {attestors.length > 0 ? (
        <ul className={styles.list}>
          {attestors.map((attestor) => (
            <li key={attestor.id}>
              <span>
                <strong>{attestor.fullName}</strong>
                <small>
                  {attestor.mobile} · {attestor.email}
                </small>
              </span>
              <form action={removeAttestorAction}>
                <input name="attestorId" type="hidden" value={attestor.id} />
                <button
                  aria-label={`Fjern attestanten ${attestor.fullName}`}
                  className="nivaa-button nivaa-button--quiet"
                  type="submit"
                >
                  Fjern
                </button>
              </form>
            </li>
          ))}
        </ul>
      ) : (
        <p className={styles.empty}>
          Ingen attestanter er ført på denne økta ennå.
        </p>
      )}

      <form action={formAction} className={styles.form}>
        <input name="practiceEntryId" type="hidden" value={practiceEntryId} />
        <input name="enrollmentId" type="hidden" value={enrollmentId} />
        <input name="courseRunId" type="hidden" value={courseRunId} />

        <label>
          <span>Navn</span>
          <input
            aria-describedby={
              fieldError?.field === "fullName" ? errorId : undefined
            }
            aria-invalid={fieldError?.field === "fullName" || undefined}
            autoFocus={fieldError?.field === "fullName"}
            autoComplete="off"
            defaultValue={fieldError?.values.fullName ?? ""}
            name="fullName"
            required
            type="text"
          />
        </label>
        <label>
          <span>Mobil</span>
          <input
            aria-describedby={
              fieldError?.field === "mobile" ? errorId : undefined
            }
            aria-invalid={fieldError?.field === "mobile" || undefined}
            autoFocus={fieldError?.field === "mobile"}
            autoComplete="off"
            defaultValue={fieldError?.values.mobile ?? ""}
            inputMode="tel"
            name="mobile"
            required
            type="tel"
          />
        </label>
        <label>
          <span>E-post</span>
          <input
            aria-describedby={
              fieldError?.field === "email" ? errorId : undefined
            }
            aria-invalid={fieldError?.field === "email" || undefined}
            autoFocus={fieldError?.field === "email"}
            autoComplete="off"
            defaultValue={fieldError?.values.email ?? ""}
            name="email"
            required
            type="email"
          />
        </label>

        {fieldError ? (
          <p className={styles.error} id={errorId} role="alert">
            <span aria-hidden="true">⚠</span> {fieldError.message}
          </p>
        ) : null}

        <button className="nivaa-button nivaa-button--secondary" type="submit">
          Legg til attestant
        </button>
      </form>
    </details>
  );
}
