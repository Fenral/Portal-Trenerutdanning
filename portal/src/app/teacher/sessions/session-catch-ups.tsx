"use client";

import { useActionState } from "react";
import { useFormStatus } from "react-dom";

import {
  recordCatchUpAction,
  removeCatchUpAction,
  searchCatchUpAction,
  type CatchUpSearchState,
} from "./catch-up-actions";
import styles from "./session-catch-ups.module.css";

export type SessionCatchUp = Readonly<{
  enrollmentId: string;
  name: string;
  courseTitle: string;
  sessionTitle: string;
}>;

type SessionCatchUpsProps = Readonly<{
  sessionId: string;
  returnPath: string;
  catchUps: readonly SessionCatchUp[];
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
 * Deltakere fra andre kurs som tar igjen en samling her. Kurslæreren på
 * denne samlingen fører dem, og oppmøtet teller på deres eget kurs.
 */
export function SessionCatchUps({
  sessionId,
  returnPath,
  catchUps,
}: SessionCatchUpsProps) {
  const [search, searchAction] = useActionState(
    searchCatchUpAction,
    EMPTY_SEARCH,
  );

  return (
    <section aria-labelledby="catch-up-title" className={styles.catchUps}>
      <h3 id="catch-up-title">Fra andre kurs</h3>
      {catchUps.length > 0 ? (
        <ul className={styles.rows}>
          {catchUps.map((entry) => (
            <li key={entry.enrollmentId}>
              <p>
                <strong>{entry.name}</strong>
                <small>
                  Tar igjen {entry.sessionTitle}, {entry.courseTitle}
                </small>
              </p>
              <form action={removeCatchUpAction}>
                <input name="hostSessionId" type="hidden" value={sessionId} />
                <input name="returnPath" type="hidden" value={returnPath} />
                <input
                  name="enrollmentId"
                  type="hidden"
                  value={entry.enrollmentId}
                />
                <SubmitButton label="Fjern" srLabel={entry.name} />
              </form>
            </li>
          ))}
        </ul>
      ) : null}

      <details className={styles.add}>
        <summary className="nivaa-button nivaa-button--secondary">
          Legg til
          <span className="nivaa-sr-only"> deltaker fra et annet kurs</span>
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
                  <form action={recordCatchUpAction}>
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
                      label="Før"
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
    </section>
  );
}
