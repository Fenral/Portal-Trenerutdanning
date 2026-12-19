"use client";

import { useEffect, useState } from "react";
import { useFormStatus } from "react-dom";

import {
  chooseAttendanceStatus,
  initialAttendanceDraft,
  isAttendanceDraftDirty,
  type AttendanceDraft,
} from "@/features/attendance/batch";
import { countLabel } from "@/lib/plural";

import { AttendanceChoice } from "../attendance/attendance-choice";
import { recordAttendanceBatchAction } from "../participants/actions";

import styles from "./session-attendance.module.css";

export type SessionAttendanceParticipant = Readonly<{
  enrollmentId: string;
  name: string;
  club?: string | null;
  plannedMinutes: number;
  presentMinutes: number;
  recorded: boolean;
  absenceNote: string | null;
}>;

type SessionAttendanceProps = Readonly<{
  sessionId: string;
  sessionTitle: string;
  /** Samlingens start (ISO); gir timeplan i «Legg til når». */
  sessionStartsAt?: string;
  participants: readonly SessionAttendanceParticipant[];
  /** Hvor lagringen sender læreren tilbake (med ?kurs= og ?samling=). */
  returnPath: string;
  /** Satt når samlingen ikke har startet: føringen er sperret. */
  notStartedReason?: string | null;
  /** På samlingssiden ligger føringen bak «Før oppmøte». */
  collapsible?: boolean;
}>;

function SaveButton({ changes }: Readonly<{ changes: number }>) {
  const { pending } = useFormStatus();
  return (
    <button
      className={`nivaa-button nivaa-button--primary ${styles.save}`}
      disabled={changes === 0 || pending}
      type="submit"
    >
      {pending ? "Lagrer …" : "Lagre oppmøte"}
    </button>
  );
}

/**
 * Oppmøte for hele samlingen i én liste og én lagring. Brukes på
 * Oppmøte-siden og på samlingssiden. Bare rader læreren har endret sendes;
 * hver rad lagres med samme RPC som før.
 */
export function SessionAttendance({
  sessionId,
  sessionTitle,
  sessionStartsAt,
  participants,
  returnPath,
  notStartedReason = null,
  collapsible = false,
}: SessionAttendanceProps) {
  const [drafts, setDrafts] = useState<Record<string, AttendanceDraft>>(() =>
    Object.fromEntries(
      participants.map((participant) => [
        participant.enrollmentId,
        initialAttendanceDraft(participant),
      ]),
    ),
  );

  const changes = Object.values(drafts).filter(isAttendanceDraftDirty).length;
  const recordedOrChosen = participants.filter(
    (participant) => drafts[participant.enrollmentId]?.status !== "unset",
  ).length;
  const unset = participants.length - recordedOrChosen;

  // Ulagrede endringer skal ikke forsvinne ved et feiltrykk på telefonen.
  useEffect(() => {
    if (changes === 0) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [changes]);

  function update(enrollmentId: string, draft: AttendanceDraft) {
    setDrafts((current) => ({ ...current, [enrollmentId]: draft }));
  }

  function markRestPresent() {
    setDrafts((current) =>
      Object.fromEntries(
        participants.map((participant) => {
          const draft = current[participant.enrollmentId];
          const plannedHours = Math.max(
            1,
            Math.round(participant.plannedMinutes / 60),
          );
          return [
            participant.enrollmentId,
            draft.status === "unset"
              ? chooseAttendanceStatus(draft, "present", plannedHours)
              : draft,
          ];
        }),
      ),
    );
  }

  const content =
    participants.length === 0 ? (
      <p className={styles.empty}>Kurset har ingen aktive deltakere.</p>
    ) : (
      <form action={recordAttendanceBatchAction} className={styles.sheet}>
        <input name="returnPath" type="hidden" value={returnPath} />

        {notStartedReason ? (
          <p className={styles.locked} role="note">
            <span aria-hidden="true">◇</span> {notStartedReason}
          </p>
        ) : (
          <div className={styles.toolbar}>
            <p>
              <strong>
                {recordedOrChosen} av {participants.length}
              </strong>{" "}
              har oppmøte
            </p>
            <button
              className="nivaa-button nivaa-button--secondary"
              disabled={unset === 0}
              onClick={markRestPresent}
              type="button"
            >
              {unset === participants.length
                ? "Alle til stede"
                : `Resten til stede (${unset})`}
            </button>
          </div>
        )}

        <ul
          aria-label={`Oppmøteføring for ${sessionTitle}`}
          className={styles.rows}
        >
          {participants.map((participant) => {
            const draft = drafts[participant.enrollmentId];
            const dirty = isAttendanceDraftDirty(draft);
            return (
              <li
                data-dirty={dirty || undefined}
                key={participant.enrollmentId}
              >
                <p className={styles.person}>
                  <strong>{participant.name}</strong>
                  {participant.club ? <small>{participant.club}</small> : null}
                </p>
                <span
                  className={styles.state}
                  data-state={
                    dirty ? "dirty" : participant.recorded ? "saved" : "empty"
                  }
                >
                  {dirty
                    ? "● Ikke lagret"
                    : participant.recorded
                      ? "✓ Registrert"
                      : "◇ Ikke registrert"}
                </span>
                <AttendanceChoice
                  disabled={Boolean(notStartedReason)}
                  draft={draft}
                  label={participant.name}
                  onChange={(next) => update(participant.enrollmentId, next)}
                  row={{
                    rowKey: participant.enrollmentId,
                    enrollmentId: participant.enrollmentId,
                    sessionId,
                    plannedMinutes: participant.plannedMinutes,
                    presentMinutes: participant.presentMinutes,
                    recorded: participant.recorded,
                    absenceNote: participant.absenceNote,
                    startsAt: sessionStartsAt ?? null,
                  }}
                />
              </li>
            );
          })}
        </ul>

        {notStartedReason ? null : (
          <div className={styles.saveBar}>
            <p aria-live="polite">
              {changes === 0
                ? "Ingen endringer å lagre"
                : `${countLabel(changes, "endring", "endringer")} ikke lagret`}
            </p>
            <SaveButton changes={changes} />
          </div>
        )}
      </form>
    );

  if (!collapsible) return content;
  return (
    <details className={styles.collapsible}>
      <summary className={`nivaa-button nivaa-button--secondary`}>
        Før oppmøte
      </summary>
      {content}
    </details>
  );
}
