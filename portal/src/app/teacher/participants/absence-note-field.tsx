import styles from "./participants.module.css";

/**
 * Valgfritt «når»-notat for et registrert fravær. «Når» føres med et
 * ekstratrykk: en sekundær knapp (native <details>, robust uten JS) åpner
 * tekstfeltet, og notatet lagres av skjemaets vanlige lagre-knapp — samme
 * serveraction som fraværstimene. Feltet er alltid med i innsendingen, så
 * et eksisterende notat bevares selv om det aldri åpnes.
 */
export function AbsenceNoteField({ note }: Readonly<{ note: string }>) {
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
