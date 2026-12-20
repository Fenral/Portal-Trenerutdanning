"use client";

import { useActionState, useState } from "react";

import {
  requestSupervisorConfirmationAction,
  revokeSupervisorLinkAction,
  saveSupervisorAction,
  type SupervisorFormState,
} from "./supervisor-actions";
import { SupervisorBadge } from "./SupervisorBadge";
import {
  formatConfirmationDate,
  type SupervisorStatus,
} from "./supervisor-link";

import styles from "./SupervisorPanel.module.css";

type Supervisor = Readonly<{
  fullName: string;
  email: string | null;
  roleTitle: string | null;
  clubName: string | null;
}>;

/**
 * Veileder i klubben: hvem det er, lenken som ber om bekreftelse, og siste
 * bekreftelse. Brukes av deltakeren på praksissiden og av kurslæreren i
 * praksisrapporten («who» styrer bare ordlyden).
 */
export function SupervisorPanel({
  activityId,
  enrollmentId,
  entryCount,
  status,
  supervisor,
  who,
}: Readonly<{
  activityId: string;
  enrollmentId: string;
  entryCount: number;
  status: SupervisorStatus;
  supervisor: Supervisor | null;
  who: "student" | "teacher";
}>) {
  const [saveState, saveAction, saving] = useActionState(
    saveSupervisorAction,
    null,
  );
  const [linkState, linkAction, linking] = useActionState(
    requestSupervisorConfirmationAction,
    null,
  );
  const [revokeState, revokeAction, revoking] = useActionState(
    revokeSupervisorLinkAction,
    null,
  );
  const [editing, setEditing] = useState(false);
  // En feil holder skjemaet åpent til brukeren retter den eller avbryter.
  const [dismissed, setDismissed] = useState<SupervisorFormState>(null);
  const failed = saveState !== null && !saveState.ok && saveState !== dismissed;
  // Uten veileder vises en knapp, ikke hele skjemaet: skjemaet tok så mye
  // plass at føringen av økter havnet under bretten (Sivert 19.12).
  const showForm = editing || saving || failed;

  const confirmation = status.confirmation;
  const revokedAt = revokeState?.kind === "revoked" ? revokeState.at : 0;
  // Den siste handlingen vinner: en lenke som er trukket tilbake etter at den
  // ble laget, skal ikke vises lenger.
  const issued =
    linkState?.kind === "issued" && linkState.at > revokedAt ? linkState : null;
  const activeLink = revokedAt && !issued ? null : status.activeLink;
  const linkError =
    linkState?.kind === "error"
      ? linkState.message
      : revokeState?.kind === "error"
        ? revokeState.message
        : null;

  const hidden = (
    <>
      <input name="enrollmentId" type="hidden" value={enrollmentId} />
      <input name="activityId" type="hidden" value={activityId} />
    </>
  );

  return (
    <div className={styles.panel} data-guide="veileder">
      {supervisor && !showForm ? (
        <div className={styles.person}>
          <strong>{supervisor.fullName}</strong>
          <span>
            {[supervisor.roleTitle, supervisor.clubName, supervisor.email]
              .filter(Boolean)
              .join(", ")}
          </span>
          <button
            className={styles.textButton}
            onClick={() => setEditing(true)}
            type="button"
          >
            Endre veileder
          </button>
        </div>
      ) : null}

      {!supervisor?.email && !showForm ? (
        <div className={styles.person}>
          <span>
            {who === "student"
              ? "Ikke registrert. Veilederen bekrefter praksisen din via en lenke, uten å logge inn."
              : "Ikke registrert. Veilederen bekrefter praksisen via en lenke, uten å logge inn."}
          </span>
          <button
            className={styles.textButton}
            onClick={() => setEditing(true)}
            type="button"
          >
            Legg til veileder
          </button>
        </div>
      ) : null}

      {saveState?.ok && !showForm ? (
        <p className={styles.ok} role="status">
          {saveState.message}
        </p>
      ) : null}

      {showForm ? (
        <form
          action={saveAction}
          className={styles.form}
          onSubmit={() => setEditing(false)}
        >
          {hidden}
          <p className={styles.hint}>
            {supervisor?.email
              ? "Lenker til forrige veileder slutter å virke når du bytter."
              : who === "student"
                ? "Før veilederen din i klubben. Veilederen bekrefter praksisen din via en lenke, uten å logge inn."
                : "Før deltakerens veileder i klubben. Veilederen bekrefter praksisen via en lenke, uten å logge inn."}
          </p>
          <label>
            <span>Navn</span>
            <input
              aria-invalid={saveState?.field === "fullName" || undefined}
              autoComplete="off"
              defaultValue={saveState?.values?.fullName ?? supervisor?.fullName}
              maxLength={120}
              name="fullName"
              required
            />
          </label>
          <label>
            <span>E-post</span>
            <input
              aria-invalid={saveState?.field === "email" || undefined}
              autoComplete="off"
              defaultValue={
                saveState?.values?.email ?? supervisor?.email ?? undefined
              }
              inputMode="email"
              maxLength={254}
              name="email"
              required
              type="email"
            />
          </label>
          {failed && saveState ? (
            <p className={styles.error} role="alert">
              {saveState.message}
            </p>
          ) : null}
          <div className={styles.actions}>
            <button
              className="nivaa-button nivaa-button--secondary"
              disabled={saving}
              type="submit"
            >
              {saving ? "Lagrer …" : "Lagre veileder"}
            </button>
            {supervisor?.email ? (
              <button
                className="nivaa-button nivaa-button--quiet"
                onClick={() => {
                  setEditing(false);
                  setDismissed(saveState);
                }}
                type="button"
              >
                Avbryt
              </button>
            ) : null}
          </div>
        </form>
      ) : null}

      {confirmation ? (
        <>
          <SupervisorBadge
            confirmation={confirmation}
            entryCount={entryCount}
          />
          {confirmation.comment ? (
            <blockquote className={styles.comment}>
              {confirmation.comment}
            </blockquote>
          ) : null}
        </>
      ) : null}

      {supervisor?.email && !showForm ? (
        <div className={styles.link}>
          {issued ? (
            <div className={styles.issued} role="status">
              <p>
                {issued.emailed
                  ? `Lenken er sendt til ${issued.supervisorEmail}.`
                  : `E-posten ble ikke sendt. Kopier lenken og send den til ${issued.supervisorName} selv.`}{" "}
                Den virker til {formatConfirmationDate(issued.expiresAt)}.
              </p>
              {issued.url ? <CopyLink url={issued.url} /> : null}
            </div>
          ) : activeLink ? (
            <p className={styles.meta}>
              Lenke sendt {formatConfirmationDate(activeLink.createdAt)}. Virker
              til {formatConfirmationDate(activeLink.expiresAt)}.
            </p>
          ) : null}

          {linkError ? (
            <p className={styles.error} role="alert">
              {linkError}
            </p>
          ) : null}

          <div className={styles.actions}>
            <form action={linkAction}>
              {hidden}
              {/* Venter «Send hele praksisen» på veilederen, sender en ny
                  lenke praksisen videre på samme måte. */}
              {status.signoffPending && !revokedAt ? (
                <input name="purpose" type="hidden" value="signoff" />
              ) : null}
              <button
                className="nivaa-button nivaa-button--secondary"
                disabled={linking}
                type="submit"
              >
                {linking
                  ? "Lager lenke …"
                  : activeLink || issued
                    ? "Send ny lenke"
                    : "Be veileder bekrefte"}
              </button>
            </form>
            {activeLink || issued ? (
              <form action={revokeAction}>
                {hidden}
                <button
                  className="nivaa-button nivaa-button--quiet"
                  disabled={revoking}
                  type="submit"
                >
                  Trekk tilbake lenken
                </button>
              </form>
            ) : null}
          </div>
          {revokedAt && !issued ? (
            <p className={styles.ok} role="status">
              Lenken virker ikke lenger.
            </p>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

export function CopyLink({ url }: Readonly<{ url: string }>) {
  const [copied, setCopied] = useState(false);
  return (
    <div className={styles.copy}>
      <label>
        <span>Lenke til veilederen</span>
        <input
          onFocus={(event) => event.currentTarget.select()}
          readOnly
          value={url}
        />
      </label>
      <button
        className="nivaa-button nivaa-button--secondary"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(url);
            setCopied(true);
          } catch {
            setCopied(false);
          }
        }}
        type="button"
      >
        {copied ? "Kopiert" : "Kopier"}
      </button>
    </div>
  );
}
