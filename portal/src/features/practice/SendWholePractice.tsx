"use client";

import { useActionState } from "react";

import {
  revokeSupervisorLinkAction,
  sendPracticeToMentorAction,
} from "./supervisor-actions";
import { formatConfirmationDate, type Mentor } from "./supervisor-link";

import panelStyles from "./SupervisorPanel.module.css";
import styles from "./PracticePlan.module.css";

/**
 * «Send praksisen» for deltakeren. Praksisen går til mentoren, som godkjenner
 * den på en egen side (besluttet av Sivert 29.12.2026). Den teller først da.
 */
export function SendWholePractice({
  activityId,
  enrollmentId,
  mentor,
  missing,
  pending,
}: Readonly<{
  activityId: string;
  enrollmentId: string;
  mentor: Mentor | null;
  /** Det som gjenstår før praksisen kan sendes. */
  missing: readonly string[];
  /** Praksisen ligger hos mentoren. */
  pending: Readonly<{ supervisorName: string; createdAt: string }> | null;
}>) {
  const [sendState, sendAction, sending] = useActionState(
    sendPracticeToMentorAction,
    null,
  );
  const [revokeState, revokeAction, revoking] = useActionState(
    revokeSupervisorLinkAction,
    null,
  );

  const revokedAt = revokeState?.kind === "revoked" ? revokeState.at : 0;
  const sent =
    sendState?.kind === "sent" && sendState.at > revokedAt ? sendState : null;
  const waiting = sent
    ? {
        supervisorName: sent.supervisorName,
        createdAt: pending?.createdAt ?? new Date(sent.at).toISOString(),
      }
    : pending;
  const error =
    sendState?.kind === "error"
      ? sendState.message
      : revokeState?.kind === "error"
        ? revokeState.message
        : null;

  const hidden = (
    <>
      <input name="activityId" type="hidden" value={activityId} />
      <input name="enrollmentId" type="hidden" value={enrollmentId} />
    </>
  );
  const errorNote = error ? (
    <p className="ds-validation-message" role="alert">
      {error}
    </p>
  ) : null;

  if (waiting) {
    return (
      <section
        aria-labelledby="send-tittel"
        className={styles.final}
        data-ready="true"
      >
        <div className={panelStyles.issued}>
          <h2 id="send-tittel">Hos kontaktperson</h2>
          <p role={sent ? "status" : undefined}>
            Sendt til {waiting.supervisorName}{" "}
            {formatConfirmationDate(waiting.createdAt)}. Loggen er låst til
            kontaktpersonen har svart.
          </p>
          {sent?.demoUrl ? (
            <p>
              Demo uten e-post:{" "}
              <a href={sent.demoUrl}>åpne kontaktpersonens side</a>
            </p>
          ) : null}
          {errorNote}
        </div>
        <div className={panelStyles.actions}>
          <form action={sendAction}>
            {hidden}
            <button
              className="ds-button"
              data-variant="secondary"
              disabled={sending}
              type="submit"
            >
              {sending ? "Sender …" : "Send på nytt"}
            </button>
          </form>
          <form action={revokeAction}>
            {hidden}
            <button
              className="ds-button"
              data-variant="tertiary"
              disabled={revoking}
              type="submit"
            >
              {revoking ? "Tar tilbake …" : "Ta tilbake"}
            </button>
          </form>
        </div>
      </section>
    );
  }

  const ready = missing.length === 0;
  const canSend = ready && Boolean(mentor?.email);

  return (
    <section
      aria-labelledby="send-tittel"
      className={styles.final}
      data-ready={canSend ? "true" : "false"}
    >
      <div>
        <h2 id="send-tittel">Send praksisen</h2>
        {!ready ? (
          <details className={styles.missing}>
            <summary>Hva mangler?</summary>
            <ul>
              {missing.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </details>
        ) : canSend && mentor ? (
          <p>Går til {mentor.fullName}, som må godkjenne den.</p>
        ) : (
          <p>Legg til kontaktperson øverst på siden først.</p>
        )}
        {errorNote}
      </div>
      <form action={sendAction}>
        {hidden}
        <button
          className="ds-button"
          data-variant={canSend ? "primary" : "secondary"}
          disabled={!canSend || sending}
          type="submit"
        >
          {sending ? "Sender …" : "Send"}
          <span className="nivaa-sr-only"> praksisen til kontaktpersonen</span>
        </button>
      </form>
    </section>
  );
}
