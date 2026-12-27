"use client";

import { useId } from "react";

import {
  batchField,
  chooseAttendanceStatus,
  isAttendanceDraftDirty,
  setAbsenceHours,
  setCaughtUp,
  type AttendanceDraft,
} from "@/features/attendance/batch";

import { AbsenceNoteField } from "../participants/absence-note-field";

import styles from "./attendance-choice.module.css";

export type AttendanceChoiceRow = Readonly<{
  /** Radnøkkel i skjemaet (unik per skjema). */
  rowKey: string;
  enrollmentId: string;
  sessionId: string;
  plannedMinutes: number;
  presentMinutes: number;
  recorded: boolean;
  absenceNote: string | null;
  /** Hvor samlingen er tatt igjen, når den er det. */
  caughtUpAt: string | null;
  /** Samlingens start (ISO); gir timeplanen i «Legg til når». */
  startsAt: string | null;
}>;

type AttendanceChoiceProps = Readonly<{
  row: AttendanceChoiceRow;
  draft: AttendanceDraft;
  onChange: (draft: AttendanceDraft) => void;
  /** Hvem eller hva raden gjelder, til skjermleser («Kari Ferdig»). */
  label: string;
  /** Sperret, f.eks. fordi samlingen ikke har startet. */
  disabled?: boolean;
  /** Kort grunn som vises ved raden når den er sperret. */
  disabledReason?: string | null;
}>;

/**
 * Til stede / Fravær for én rad, med fraværstimer når «Fravær» er valgt.
 * Store trykkflater (44 px) for bruk på telefon under samlingen. Skjulte
 * felt sendes bare for rader læreren har endret; resten lagres ikke.
 */
export function AttendanceChoice({
  row,
  draft,
  onChange,
  label,
  disabled: disabledProp = false,
  disabledReason = null,
}: AttendanceChoiceProps) {
  const groupName = useId();
  const plannedHours = Math.max(1, Math.round(row.plannedMinutes / 60));
  const disabled = disabledProp || Boolean(disabledReason);
  const dirty = !disabled && isAttendanceDraftDirty(draft);
  const key = row.rowKey;

  return (
    <div className={styles.choice}>
      <div
        aria-label={`Oppmøte for ${label}`}
        className={styles.segmented}
        role="radiogroup"
      >
        <label data-tone="present">
          <input
            checked={draft.status === "present"}
            disabled={disabled}
            name={groupName}
            onChange={() =>
              onChange(chooseAttendanceStatus(draft, "present", plannedHours))
            }
            type="radio"
            value="present"
          />
          <span>Til stede</span>
        </label>
        <label data-tone="absent">
          <input
            checked={draft.status === "absent"}
            disabled={disabled}
            name={groupName}
            onChange={() =>
              onChange(chooseAttendanceStatus(draft, "absent", plannedHours))
            }
            type="radio"
            value="absent"
          />
          <span>Fravær</span>
        </label>
      </div>

      {draft.status === "absent" && !disabled ? (
        <label className={`nivaa-check ${styles.caughtUp}`}>
          <input
            checked={draft.caughtUp ?? false}
            className="nivaa-checkbox"
            onChange={(event) =>
              onChange(setCaughtUp(draft, event.target.checked, plannedHours))
            }
            type="checkbox"
          />
          Tatt igjen
          <span className="nivaa-sr-only"> på et annet kurs, {label}</span>
        </label>
      ) : null}

      {draft.status === "absent" && draft.caughtUp && !disabled ? (
        <label className={styles.caughtUpAt}>
          Hvor
          <input
            defaultValue={row.caughtUpAt ?? ""}
            maxLength={200}
            name={dirty ? batchField("caughtUpAt", key) : `ubrukt.sted.${key}`}
            onChange={() => {
              if (!draft.touched) onChange({ ...draft, touched: true });
            }}
            required
            type="text"
          />
        </label>
      ) : null}

      {draft.status === "absent" && !draft.caughtUp && !disabled ? (
        <div className={styles.hours}>
          <button
            aria-label={`Én time mindre fravær for ${label}`}
            className={styles.step}
            disabled={draft.absenceHours <= 0}
            onClick={() =>
              onChange(
                setAbsenceHours(draft, draft.absenceHours - 1, plannedHours),
              )
            }
            type="button"
          >
            −
          </button>
          <input
            aria-label="Timer fravær"
            inputMode="numeric"
            max={plannedHours}
            min={0}
            onChange={(event) =>
              onChange(
                setAbsenceHours(
                  draft,
                  Number(event.target.value),
                  plannedHours,
                ),
              )
            }
            step={1}
            type="number"
            value={draft.absenceHours}
          />
          <button
            aria-label={`Én time mer fravær for ${label}`}
            className={styles.step}
            disabled={draft.absenceHours >= plannedHours}
            onClick={() =>
              onChange(
                setAbsenceHours(draft, draft.absenceHours + 1, plannedHours),
              )
            }
            type="button"
          >
            +
          </button>
          <span className={styles.hoursUnit}>av {plannedHours} t</span>
        </div>
      ) : null}

      {disabledReason ? (
        <p className={styles.disabledReason}>{disabledReason}</p>
      ) : null}

      {dirty ? (
        <>
          <input name="rows" type="hidden" value={key} />
          <input
            name={batchField("enrollmentId", key)}
            type="hidden"
            value={row.enrollmentId}
          />
          <input
            name={batchField("sessionId", key)}
            type="hidden"
            value={row.sessionId}
          />
          <input
            name={batchField("plannedMinutes", key)}
            type="hidden"
            value={row.plannedMinutes}
          />
          <input
            name={batchField("absenceHours", key)}
            type="hidden"
            value={draft.status === "absent" ? draft.absenceHours : 0}
          />
          {draft.caughtUp ? (
            <input
              name={batchField("caughtUp", key)}
              type="hidden"
              value="true"
            />
          ) : null}
          {row.recorded && !draft.hoursTouched ? (
            // Timene er urørt (f.eks. bare notatet er endret): behold
            // eksakte minutter i stedet for avrundede timer.
            <input
              name={batchField("presentMinutes", key)}
              type="hidden"
              value={row.presentMinutes}
            />
          ) : null}
        </>
      ) : null}

      {draft.status === "absent" && !draft.caughtUp && !disabled ? (
        <div className={styles.note}>
          <AbsenceNoteField
            name={dirty ? batchField("absenceNote", key) : `ubrukt.${key}`}
            note={row.absenceNote ?? ""}
            onTouch={() => onChange({ ...draft, touched: true })}
            schedule={
              row.startsAt
                ? {
                    startsAt: row.startsAt,
                    plannedHours,
                    onHoursChange: (hours) =>
                      onChange(setAbsenceHours(draft, hours, plannedHours)),
                  }
                : undefined
            }
          />
        </div>
      ) : null}
    </div>
  );
}
