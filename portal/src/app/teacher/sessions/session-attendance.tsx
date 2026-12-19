"use client";

import { useState } from "react";

import {
  absenceHoursFromMinutes,
  wholeHours,
} from "@/features/attendance/hours";

import { AbsenceNoteField } from "../participants/absence-note-field";
import { recordAttendanceAction } from "../participants/actions";
import formStyles from "../participants/participants.module.css";

import styles from "./sessions.module.css";

export type SessionAttendanceParticipant = Readonly<{
  enrollmentId: string;
  name: string;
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
  /** Hvor lagringen sender læreren tilbake: samlingens egen side. */
  returnPath?: string;
}>;

type AttendanceDraft = Readonly<{
  absenceSelected: boolean;
  absenceHours: string;
  touched: boolean;
}>;

/**
 * Sammenleggbar «Før oppmøte»-seksjon per samling. Gjenbruker
 * fraværsføringen fra deltakerprofilen (samme serveraction og timeregler),
 * men er visuelt sekundær: lukket som standard bak en sekundærknapp.
 */
export function SessionAttendance({
  sessionId,
  sessionTitle,
  sessionStartsAt,
  participants,
  returnPath = "/teacher/sessions",
}: SessionAttendanceProps) {
  const [drafts, setDrafts] = useState<Record<string, AttendanceDraft>>(() =>
    Object.fromEntries(
      participants.map((participant) => {
        const initialAbsence = absenceHoursFromMinutes(
          participant.plannedMinutes,
          participant.presentMinutes,
        );
        return [
          participant.enrollmentId,
          {
            absenceSelected: participant.recorded && initialAbsence > 0,
            absenceHours: String(initialAbsence),
            touched: false,
          },
        ];
      }),
    ),
  );

  function updateDraft(enrollmentId: string, patch: Partial<AttendanceDraft>) {
    setDrafts((current) => ({
      ...current,
      [enrollmentId]: { ...current[enrollmentId], ...patch, touched: true },
    }));
  }

  return (
    <details className={styles.attendance}>
      <summary
        className={`nivaa-button nivaa-button--secondary ${styles.attendanceToggle}`}
      >
        Før oppmøte
      </summary>
      <ul
        aria-label={`Oppmøteføring for ${sessionTitle}`}
        className={styles.participantRows}
      >
        {participants.map((participant) => {
          const draft = drafts[participant.enrollmentId];
          const plannedHours = wholeHours(participant.plannedMinutes);

          return (
            <li key={participant.enrollmentId}>
              <form
                action={recordAttendanceAction}
                className={formStyles.attendanceForm}
              >
                <input
                  name="enrollmentId"
                  type="hidden"
                  value={participant.enrollmentId}
                />
                <input name="sessionId" type="hidden" value={sessionId} />
                <input
                  name="plannedMinutes"
                  type="hidden"
                  value={participant.plannedMinutes}
                />
                <input name="returnPath" type="hidden" value={returnPath} />
                {participant.recorded && !draft.touched ? (
                  // Timene er urørt (f.eks. lagring av kun notat):
                  // behold eksakte minutter i stedet for avrundede timer.
                  <input
                    name="presentMinutes"
                    type="hidden"
                    value={participant.presentMinutes}
                  />
                ) : null}
                <p className={styles.participantName}>
                  <strong>{participant.name}</strong>
                  <span data-recorded={participant.recorded || undefined}>
                    {participant.recorded
                      ? "✓ Registrert"
                      : "◇ Ikke registrert"}
                  </span>
                </p>
                <label className={formStyles.absenceChoice}>
                  <input
                    checked={draft.absenceSelected}
                    onChange={(event) =>
                      updateDraft(participant.enrollmentId, {
                        absenceSelected: event.target.checked,
                        ...(event.target.checked ? {} : { absenceHours: "0" }),
                      })
                    }
                    type="checkbox"
                  />
                  <span>Registrer fravær</span>
                </label>
                {draft.absenceSelected ? (
                  <label className={formStyles.absenceHours}>
                    <span>Timer fravær</span>
                    <input
                      inputMode="numeric"
                      max={plannedHours}
                      min="0"
                      name="absenceHours"
                      onChange={(event) =>
                        updateDraft(participant.enrollmentId, {
                          absenceHours: event.target.value,
                        })
                      }
                      required
                      step="1"
                      type="number"
                      value={draft.absenceHours}
                    />
                  </label>
                ) : (
                  <input name="absenceHours" type="hidden" value="0" />
                )}
                <input
                  name="reason"
                  type="hidden"
                  value="Registrert etter samling"
                />
                <button
                  className="nivaa-button nivaa-button--secondary"
                  type="submit"
                >
                  Lagre oppmøte for {participant.name}
                </button>
                {draft.absenceSelected ? (
                  <AbsenceNoteField
                    note={participant.absenceNote ?? ""}
                    schedule={
                      sessionStartsAt
                        ? {
                            startsAt: sessionStartsAt,
                            plannedHours,
                            onHoursChange: (hours) =>
                              updateDraft(participant.enrollmentId, {
                                absenceHours: String(hours),
                              }),
                          }
                        : undefined
                    }
                  />
                ) : (
                  <input name="absenceNote" type="hidden" value="" />
                )}
              </form>
            </li>
          );
        })}
      </ul>
    </details>
  );
}
