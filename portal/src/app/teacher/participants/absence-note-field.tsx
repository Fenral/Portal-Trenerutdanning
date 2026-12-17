"use client";

import { useMemo, useState } from "react";

import {
  absenceSlotLabels,
  noteFromSlots,
  slotsFromNote,
} from "@/features/attendance/absence-slots";

import styles from "./participants.module.css";

type AbsenceNoteFieldProps = Readonly<{
  note: string;
  /** Når samlingens start er kjent, vises en timeplan i stedet for fritekst. */
  schedule?: Readonly<{
    startsAt: string;
    plannedHours: number;
    onHoursChange: (hours: number) => void;
  }>;
}>;

/**
 * «Når» for et registrert fravær. Med kjent starttid åpner «Legg til når»
 * en timeplan for samlingen (én knapp per time); markerte timer blir
 * fraværstimene og lagres som notat («09–10, 13–14»). Uten starttid faller
 * feltet tilbake til fritekst. Notatet sendes alltid med, så et eksisterende
 * notat bevares selv om det aldri åpnes.
 */
export function AbsenceNoteField({ note, schedule }: AbsenceNoteFieldProps) {
  if (!schedule) return <FreeTextNote note={note} />;
  return <ScheduleNote note={note} schedule={schedule} />;
}

function FreeTextNote({ note }: Readonly<{ note: string }>) {
  return (
    <details className={styles.absenceNoteDetails} open={note.length > 0}>
      <summary
        className={`nivaa-button nivaa-button--secondary ${styles.absenceNoteToggle}`}
      >
        Legg til når
      </summary>
      <label className={styles.absenceNote}>
        <span>Når (valgfritt)</span>
        <input
          defaultValue={note}
          maxLength={200}
          name="absenceNote"
          placeholder="f.eks. fredag etter lunsj"
          type="text"
        />
      </label>
    </details>
  );
}

function ScheduleNote({
  note,
  schedule,
}: Readonly<{
  note: string;
  schedule: NonNullable<AbsenceNoteFieldProps["schedule"]>;
}>) {
  const labels = useMemo(
    () => absenceSlotLabels(schedule.startsAt, schedule.plannedHours),
    [schedule.startsAt, schedule.plannedHours],
  );
  const [selected, setSelected] = useState<number[]>(() =>
    slotsFromNote(note, labels),
  );
  const [touched, setTouched] = useState(false);

  // Urørt fritekstnotat (fra før timeplanen fantes) beholdes uendret.
  const value =
    touched || selected.length > 0 ? noteFromSlots(labels, selected) : note;

  function toggle(index: number) {
    const next = selected.includes(index)
      ? selected.filter((item) => item !== index)
      : [...selected, index];
    setSelected(next);
    setTouched(true);
    if (next.length > 0) schedule.onHoursChange(next.length);
  }

  return (
    <details className={styles.absenceNoteDetails} open={note.length > 0}>
      <summary
        className={`nivaa-button nivaa-button--secondary ${styles.absenceNoteToggle}`}
      >
        Legg til når
      </summary>
      <input name="absenceNote" type="hidden" value={value} />
      <div
        aria-label="Timeplan: marker timene med fravær"
        className={styles.absenceSlots}
        role="group"
      >
        {labels.map((label, index) => {
          const pressed = selected.includes(index);
          return (
            <button
              aria-pressed={pressed}
              className={styles.absenceSlot}
              key={label}
              onClick={() => toggle(index)}
              type="button"
            >
              {label}
            </button>
          );
        })}
        {!touched && selected.length === 0 && note ? (
          <span className={styles.absenceSlotLegacy}>Notat: {note}</span>
        ) : null}
      </div>
    </details>
  );
}
