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
  /** Feltnavnet i skjemaet; flere rader i samme skjema trenger egne navn. */
  name?: string;
  /** Kalles når læreren endrer notatet, så raden regnes som endret. */
  onTouch?: () => void;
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
export function AbsenceNoteField({
  name = "absenceNote",
  note,
  onTouch,
  schedule,
}: AbsenceNoteFieldProps) {
  if (!schedule)
    return <FreeTextNote name={name} note={note} onTouch={onTouch} />;
  return (
    <ScheduleNote
      name={name}
      note={note}
      onTouch={onTouch}
      schedule={schedule}
    />
  );
}

function FreeTextNote({
  name,
  note,
  onTouch,
}: Readonly<{ name: string; note: string; onTouch?: () => void }>) {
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
          name={name}
          onChange={onTouch}
          placeholder="f.eks. fredag etter lunsj"
          type="text"
        />
      </label>
    </details>
  );
}

function ScheduleNote({
  name,
  note,
  onTouch,
  schedule,
}: Readonly<{
  name: string;
  note: string;
  onTouch?: () => void;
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
    onTouch?.();
    if (next.length > 0) schedule.onHoursChange(next.length);
  }

  return (
    <details className={styles.absenceNoteDetails} open={note.length > 0}>
      <summary
        className={`nivaa-button nivaa-button--secondary ${styles.absenceNoteToggle}`}
      >
        Legg til når
      </summary>
      <input name={name} type="hidden" value={value} />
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
