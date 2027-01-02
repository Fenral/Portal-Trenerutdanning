"use client";

import { useEffect, useState, useTransition } from "react";
import { useFormStatus } from "react-dom";

import { slotScheduleStart } from "@/features/attendance/absence-slots";
import {
  chooseAttendanceStatus,
  initialAttendanceDraft,
  isAttendanceDraftDirty,
  type AttendanceDraft,
} from "@/features/attendance/batch";
import { countLabel } from "@/lib/plural";

import { AttendanceChoice } from "../attendance/attendance-choice";
import { recordAttendanceBatchAction } from "../participants/actions";
import { removeCatchUpAction } from "./catch-up-actions";

import styles from "./session-attendance.module.css";

export type SessionAttendanceParticipant = Readonly<{
  enrollmentId: string;
  name: string;
  club?: string | null;
  plannedMinutes: number;
  presentMinutes: number;
  recorded: boolean;
  absenceNote: string | null;
  /** Kurset og samlingen der samlingen tas igjen, når det er avtalt. */
  caughtUpAt: string | null;
  /** Deltaker fra et annet kurs: oppmøtet føres på samlingen der. */
  guest?: Readonly<{ sessionId: string; label: string }>;
  /** Avtalen om å ta igjen samlingen, når den kan fjernes. */
  hostSessionId?: string;
}>;

type SessionAttendanceProps = Readonly<{
  sessionId: string;
  sessionTitle: string;
  /** Samlingens start (ISO); gir timeplanen som vises ved «Fravær». */
  sessionStartsAt?: string;
  sessionEndsAt?: string;
  participants: readonly SessionAttendanceParticipant[];
  /** Hvor lagringen sender læreren tilbake (med ?kurs= og ?samling=). */
  returnPath: string;
  /** På samlingssiden ligger føringen bak «Før oppmøte». */
  collapsible?: boolean;
}>;

function SaveButton({ changes }: Readonly<{ changes: number }>) {
  const { pending } = useFormStatus();
  return (
    <button
      className={`ds-button ${styles.save}`}
      data-variant="primary"
      disabled={changes === 0 || pending}
      type="submit"
    >
      {pending ? "Lagrer …" : "Lagre"}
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
  sessionEndsAt,
  participants,
  returnPath,
  collapsible = false,
}: SessionAttendanceProps) {
  const [removing, startRemoving] = useTransition();
  // Bare rader læreren har rørt; lista kan få nye deltakere fra andre kurs.
  const [drafts, setDrafts] = useState<Record<string, AttendanceDraft>>({});
  const draftFor = (participant: SessionAttendanceParticipant) =>
    drafts[participant.enrollmentId] ?? initialAttendanceDraft(participant);

  const changes = Object.values(drafts).filter(isAttendanceDraftDirty).length;
  const recordedOrChosen = participants.filter(
    (participant) => draftFor(participant).status !== "unset",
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
          const draft =
            current[participant.enrollmentId] ??
            initialAttendanceDraft(participant);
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

        <div className={styles.toolbar}>
          <p>
            <strong>
              {recordedOrChosen} av {participants.length}
            </strong>
          </p>
          <button
            className="ds-button"
            data-variant="secondary"
            disabled={unset === 0}
            onClick={markRestPresent}
            type="button"
          >
            {unset === participants.length ? "Alle møtt" : "Resten møtt"}
            <span className="nivaa-sr-only">: før som til stede</span>
          </button>
        </div>

        <ul
          aria-label={`Oppmøteføring for ${sessionTitle}`}
          className={styles.rows}
        >
          {participants.map((participant) => {
            const draft = draftFor(participant);
            const dirty = isAttendanceDraftDirty(draft);
            return (
              <li
                data-dirty={dirty || undefined}
                key={participant.enrollmentId}
              >
                <p className={styles.person}>
                  <strong>{participant.name}</strong>
                  {participant.guest ? (
                    <small>Fra {participant.guest.label}</small>
                  ) : null}
                  {participant.hostSessionId ? (
                    <button
                      className={styles.remove}
                      disabled={removing}
                      onClick={() =>
                        startRemoving(() =>
                          removeCatchUpAction({
                            hostSessionId: participant.hostSessionId ?? "",
                            enrollmentId: participant.enrollmentId,
                            returnPath,
                          }),
                        )
                      }
                      type="button"
                    >
                      Fjern
                      <span className="nivaa-sr-only">
                        {" "}
                        avtalen for {participant.name}
                      </span>
                    </button>
                  ) : null}
                </p>
                <span
                  className={styles.state}
                  data-state={
                    dirty ? "dirty" : participant.recorded ? "saved" : "empty"
                  }
                >
                  {dirty ? (
                    "Ikke lagret"
                  ) : (
                    <span className="nivaa-sr-only">
                      {participant.recorded ? "Registrert" : "Ikke registrert"}
                    </span>
                  )}
                </span>
                <AttendanceChoice
                  draft={draft}
                  label={participant.name}
                  onChange={(next) => update(participant.enrollmentId, next)}
                  row={{
                    rowKey: participant.enrollmentId,
                    enrollmentId: participant.enrollmentId,
                    sessionId: participant.guest?.sessionId ?? sessionId,
                    plannedMinutes: participant.plannedMinutes,
                    presentMinutes: participant.presentMinutes,
                    recorded: participant.recorded,
                    absenceNote: participant.absenceNote,
                    caughtUpAt: participant.caughtUpAt,
                    startsAt: slotScheduleStart(
                      sessionStartsAt,
                      sessionEndsAt,
                      participant.plannedMinutes,
                    ),
                  }}
                />
              </li>
            );
          })}
        </ul>

        <div className={styles.saveBar}>
          <p aria-live="polite">
            {changes === 0
              ? ""
              : `${countLabel(changes, "endring", "endringer")} ikke lagret`}
          </p>
          <SaveButton changes={changes} />
        </div>
      </form>
    );

  if (!collapsible) return content;
  return (
    <details className={styles.collapsible}>
      <summary className="ds-button" data-variant="secondary">
        Før oppmøte
      </summary>
      {content}
    </details>
  );
}
