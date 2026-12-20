"use client";

import { useActionState } from "react";

import { submitPracticeAction } from "@/app/student/practice/actions";

import {
  requestSupervisorConfirmationAction,
  revokeSupervisorLinkAction,
} from "./supervisor-actions";
import { formatConfirmationDate } from "./supervisor-link";
import { CopyLink } from "./SupervisorPanel";

import panelStyles from "./SupervisorPanel.module.css";
import styles from "./PracticePlan.module.css";

/**
 * «Send hele praksisen» for deltakeren. Praksisen går først til veilederen i
 * klubben, som bekrefter loggen via en lenke på e-post, og deretter til
 * kurslæreren (besluttet av Sivert 20.12). Har veilederen allerede bekreftet
 * hele loggen, går den rett til kurslæreren.
 */
export function SendWholePractice({
  activityId,
  courseRunId,
  enrollmentId,
  missing,
  pending,
  ready,
  route,
  supervisor,
}: Readonly<{
  activityId: string;
  courseRunId: string;
  enrollmentId: string;
  missing: readonly string[];
  /** Åpen lenke fra «Send hele praksisen» som venter på veilederen. */
  pending: Readonly<{
    supervisorName: string;
    createdAt: string;
    expiresAt: string;
  }> | null;
  ready: boolean;
  route: "teacher" | "supervisor";
  supervisor: Readonly<{ fullName: string; email: string | null }> | null;
}>) {
  const [linkState, linkAction, linking] = useActionState(
    requestSupervisorConfirmationAction,
    null,
  );
  const [revokeState, revokeAction, revoking] = useActionState(
    revokeSupervisorLinkAction,
    null,
  );

  const revokedAt = revokeState?.kind === "revoked" ? revokeState.at : 0;
  const issued =
    linkState?.kind === "issued" &&
    linkState.submitsPractice &&
    linkState.at > revokedAt
      ? linkState
      : null;
  const waiting = issued
    ? {
        supervisorName: issued.supervisorName,
        createdAt: new Date(issued.at).toISOString(),
        expiresAt: issued.expiresAt,
      }
    : revokedAt
      ? null
      : pending;
  const error =
    linkState?.kind === "error"
      ? linkState.message
      : revokeState?.kind === "error"
        ? revokeState.message
        : null;

  const hidden = (
    <>
      <input name="activityId" type="hidden" value={activityId} />
      <input name="enrollmentId" type="hidden" value={enrollmentId} />
      <input name="courseRunId" type="hidden" value={courseRunId} />
    </>
  );

  if (waiting) {
    return (
      <section
        aria-labelledby="send-tittel"
        className={styles.final}
        data-ready="true"
      >
        <div className={panelStyles.issued}>
          <h2 id="send-tittel">Venter på veilederen</h2>
          <p>
            {issued && !issued.emailed
              ? `E-posten ble ikke sendt. Kopier lenken og send den til ${waiting.supervisorName} selv.`
              : `Sendt til ${waiting.supervisorName} ${formatConfirmationDate(waiting.createdAt)}.`}{" "}
            Når veilederen har bekreftet loggen, går praksisen til kurslæreren.
            Loggen er låst så lenge. Lenken virker til{" "}
            {formatConfirmationDate(waiting.expiresAt)}.
          </p>
          {issued?.url ? <CopyLink url={issued.url} /> : null}
          {error ? (
            <p className={panelStyles.error} role="alert">
              {error}
            </p>
          ) : null}
        </div>
        <form action={revokeAction}>
          {hidden}
          <button
            className="nivaa-button nivaa-button--quiet"
            disabled={revoking}
            type="submit"
          >
            {revoking ? "Tar tilbake …" : "Ta tilbake og fortsett å føre"}
          </button>
        </form>
      </section>
    );
  }

  const hasSupervisor = Boolean(supervisor?.email);
  const canSend = ready && (route === "teacher" || hasSupervisor);

  return (
    <section
      aria-labelledby="send-tittel"
      className={styles.final}
      data-ready={canSend ? "true" : "false"}
    >
      <div>
        <h2 id="send-tittel">Send hele praksisen</h2>
        {!ready ? (
          <p>Kan sendes når dette er på plass: {missing.join(", ")}.</p>
        ) : route === "teacher" ? (
          <p>
            Veilederen har bekreftet hele loggen. Send den til kurslæreren for
            endelig godkjenning.
          </p>
        ) : hasSupervisor && supervisor ? (
          <p>
            Alle krav er godkjent og totalen er nådd. Praksisen går først til{" "}
            {supervisor.fullName}, som bekrefter loggen via en lenke på e-post.
            Deretter går den til kurslæreren for endelig godkjenning.
          </p>
        ) : (
          <p>
            Alle krav er godkjent og totalen er nådd. Legg til veilederen din i
            klubben øverst på siden, så kan du sende praksisen.
          </p>
        )}
        {error ? (
          <p className={panelStyles.error} role="alert">
            {error}
          </p>
        ) : null}
      </div>
      {route === "teacher" ? (
        <form action={submitPracticeAction}>
          {hidden}
          <button
            className="nivaa-button nivaa-button--primary"
            disabled={!canSend}
            type="submit"
          >
            Send hele praksisen
          </button>
        </form>
      ) : (
        <form action={linkAction}>
          {hidden}
          <input name="purpose" type="hidden" value="signoff" />
          <button
            className="nivaa-button nivaa-button--primary"
            disabled={!canSend || linking}
            type="submit"
          >
            {linking ? "Sender …" : "Send hele praksisen"}
          </button>
        </form>
      )}
    </section>
  );
}
