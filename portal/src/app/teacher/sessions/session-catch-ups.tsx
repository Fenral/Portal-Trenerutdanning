"use client";

import { useActionState } from "react";
import { useFormStatus } from "react-dom";

import {
  planCatchUpAction,
  searchCatchUpAction,
  type CatchUpSearchState,
} from "./catch-up-actions";
import styles from "./session-catch-ups.module.css";

/** Samling på et annet kurs der denne samlingen kan tas igjen. */
export type CatchUpHost = Readonly<{ id: string; label: string }>;

type SessionCatchUpsProps = Readonly<{
  sessionId: string;
  returnPath: string;
  /** Kursets egne deltakere som mangler samlingen og ikke har avtale. */
  missing: readonly Readonly<{ enrollmentId: string; name: string }>[];
  hosts: readonly CatchUpHost[];
}>;

const EMPTY_SEARCH: CatchUpSearchState = {
  query: "",
  candidates: null,
  error: null,
};

function SubmitButton({
  label,
  srLabel,
  tone = "secondary",
}: Readonly<{ label: string; srLabel?: string; tone?: string }>) {
  const { pending } = useFormStatus();
  return (
    <button
      className={`nivaa-button nivaa-button--${tone}`}
      disabled={pending}
      type="submit"
    >
      {label}
      {srLabel ? <span className="nivaa-sr-only"> {srLabel}</span> : null}
    </button>
  );
}

/**
 * Å ta igjen en samling på et annet kurs. Avtalen legges inn av kurslæreren
 * på det ene eller det andre kurset, og deltakeren står da i oppmøtelista på
 * begge.
 */
export function SessionCatchUps({
  sessionId,
  returnPath,
  missing,
  hosts,
}: SessionCatchUpsProps) {
  const [search, searchAction] = useActionState(
    searchCatchUpAction,
    EMPTY_SEARCH,
  );

  return (
    <section aria-labelledby="catch-up-title" className={styles.catchUps}>
      <h3 id="catch-up-title">Tar igjen samling</h3>

      <details className={styles.add}>
        <summary className="nivaa-button nivaa-button--secondary">
          Hit fra et annet kurs
        </summary>
        <form action={searchAction} className={styles.search} role="search">
          <input name="hostSessionId" type="hidden" value={sessionId} />
          <label>
            Navn
            <input
              autoComplete="off"
              defaultValue={search.query}
              key={search.query}
              minLength={3}
              name="query"
              required
              type="search"
            />
          </label>
          <SubmitButton label="Søk" />
        </form>

        <div aria-live="polite">
          {search.error ? (
            <p className={styles.message}>{search.error}</p>
          ) : null}
          {search.candidates?.length === 0 ? (
            <p className={styles.message}>
              Ingen treff på andre kurs på samme nivå.
            </p>
          ) : null}
        </div>

        {search.candidates?.length ? (
          <ul aria-label="Treff" className={styles.rows}>
            {search.candidates.map((candidate) => (
              <li key={candidate.enrollmentId}>
                <p>
                  <strong>{candidate.name}</strong>
                  <small>
                    {[candidate.courseTitle, candidate.club]
                      .filter(Boolean)
                      .join(", ")}
                  </small>
                </p>
                {candidate.sessions.length === 0 ? (
                  <p className={styles.message}>Mangler ingen samling</p>
                ) : (
                  <form action={planCatchUpAction}>
                    <input
                      name="hostSessionId"
                      type="hidden"
                      value={sessionId}
                    />
                    <input name="returnPath" type="hidden" value={returnPath} />
                    <input
                      name="enrollmentId"
                      type="hidden"
                      value={candidate.enrollmentId}
                    />
                    <label>
                      Tar igjen
                      <select name="sessionId">
                        {candidate.sessions.map((session) => (
                          <option key={session.id} value={session.id}>
                            {session.title}
                          </option>
                        ))}
                      </select>
                    </label>
                    <SubmitButton
                      label="Legg til"
                      srLabel={candidate.name}
                      tone="primary"
                    />
                  </form>
                )}
              </li>
            ))}
          </ul>
        ) : null}
      </details>

      {missing.length > 0 && hosts.length > 0 ? (
        <details className={styles.add}>
          <summary className="nivaa-button nivaa-button--secondary">
            Herfra til et annet kurs
          </summary>
          <form action={planCatchUpAction}>
            <input name="sessionId" type="hidden" value={sessionId} />
            <input name="returnPath" type="hidden" value={returnPath} />
            <label>
              Deltaker
              <select name="enrollmentId">
                {missing.map((participant) => (
                  <option
                    key={participant.enrollmentId}
                    value={participant.enrollmentId}
                  >
                    {participant.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Tar igjen på
              <select name="hostSessionId">
                {hosts.map((host) => (
                  <option key={host.id} value={host.id}>
                    {host.label}
                  </option>
                ))}
              </select>
            </label>
            <SubmitButton label="Legg til" tone="primary" />
          </form>
        </details>
      ) : null}
    </section>
  );
}
