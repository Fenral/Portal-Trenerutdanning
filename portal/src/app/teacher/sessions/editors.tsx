import type { StudentResourceView } from "@/features/content/student-data";
import type { ProgramItemView } from "@/features/learning/StudentSessions";
import { programDayLabel } from "@/features/learning/session-program";

import {
  deleteProgramItemAction,
  saveProgramItemAction,
  saveSessionNoteAction,
} from "./actions";
import styles from "./editors.module.css";

/** Friteksten i Informasjon, redigert rett på samlingssiden. */
export function NoteEditor({
  sessionId,
  body,
}: Readonly<{ sessionId: string; body: string }>) {
  return (
    <form action={saveSessionNoteAction} className={styles.form}>
      <input name="sessionId" type="hidden" value={sessionId} />
      <label htmlFor="session-note">
        Tekst til deltakerne
        <small>Oppmøtested, hva de skal ha med, mat, overnatting.</small>
        <textarea
          defaultValue={body}
          id="session-note"
          maxLength={4000}
          name="body"
          rows={5}
        />
      </label>
      <div className={styles.actions}>
        <button className="nivaa-button nivaa-button--secondary" type="submit">
          Lagre tekst
        </button>
      </div>
    </form>
  );
}

function ProgramFields({
  idPrefix,
  days,
  files,
  item,
}: Readonly<{
  idPrefix: string;
  days: readonly string[];
  files: readonly StudentResourceView[];
  item?: ProgramItemView;
}>) {
  return (
    <>
      <div className={styles.row}>
        <label htmlFor={`${idPrefix}-day`}>
          Dag
          <select
            defaultValue={item?.day ?? days[0]}
            id={`${idPrefix}-day`}
            name="day"
          >
            {days.map((day) => (
              <option key={day} value={day}>
                {programDayLabel(day)}
              </option>
            ))}
          </select>
        </label>
        <label htmlFor={`${idPrefix}-start`}>
          Fra
          <input
            defaultValue={item?.startTime ?? ""}
            id={`${idPrefix}-start`}
            name="startTime"
            required
            step={300}
            type="time"
          />
        </label>
        <label htmlFor={`${idPrefix}-end`}>
          <span>
            Til <small>(valgfritt)</small>
          </span>
          <input
            defaultValue={item?.endTime ?? ""}
            id={`${idPrefix}-end`}
            name="endTime"
            step={300}
            type="time"
          />
        </label>
      </div>
      <label htmlFor={`${idPrefix}-title`}>
        Hva skjer
        <input
          defaultValue={item?.title ?? ""}
          id={`${idPrefix}-title`}
          maxLength={120}
          name="title"
          required
          type="text"
        />
      </label>
      <label htmlFor={`${idPrefix}-note`}>
        <span>
          Kort notat <small>(valgfritt, f.eks. «På rangen»)</small>
        </span>
        <input
          defaultValue={item?.note ?? ""}
          id={`${idPrefix}-note`}
          maxLength={300}
          name="note"
          type="text"
        />
      </label>
      <div className={styles.row}>
        <label htmlFor={`${idPrefix}-link`}>
          <span>
            Lenke <small>(f.eks. presentasjonen på Vercel)</small>
          </span>
          <input
            defaultValue={item?.linkUrl ?? ""}
            id={`${idPrefix}-link`}
            inputMode="url"
            name="linkUrl"
            placeholder="https://"
            type="text"
          />
        </label>
        {files.length ? (
          <label htmlFor={`${idPrefix}-file`}>
            Eller en fil fra samlingen
            <select
              defaultValue={item?.resourceItemId ?? ""}
              id={`${idPrefix}-file`}
              name="resourceItemId"
            >
              <option value="">Ingen fil</option>
              {files.map((file) => (
                <option key={file.id} value={file.id}>
                  {file.title}
                </option>
              ))}
            </select>
          </label>
        ) : null}
      </div>
    </>
  );
}

/** «Endre» og «Slett» under hvert programpunkt. */
export function ProgramItemEditor({
  sessionId,
  item,
  days,
  files,
}: Readonly<{
  sessionId: string;
  item: ProgramItemView;
  days: readonly string[];
  files: readonly StudentResourceView[];
}>) {
  return (
    <details className={styles.inline}>
      <summary>
        Endre<span className="nivaa-sr-only"> {item.title}</span>
      </summary>
      <form action={saveProgramItemAction} className={styles.form}>
        <input name="sessionId" type="hidden" value={sessionId} />
        <input name="itemId" type="hidden" value={item.id} />
        <ProgramFields
          days={days}
          files={files}
          idPrefix={`item-${item.id}`}
          item={item}
        />
        <div className={styles.actions}>
          <button className="nivaa-button nivaa-button--primary" type="submit">
            Lagre
          </button>
        </div>
      </form>
      <form action={deleteProgramItemAction} className={styles.deleteForm}>
        <input name="sessionId" type="hidden" value={sessionId} />
        <input name="itemId" type="hidden" value={item.id} />
        <button className="nivaa-button nivaa-button--quiet" type="submit">
          Slett punktet
        </button>
      </form>
    </details>
  );
}

export function ProgramAddForm({
  sessionId,
  days,
  files,
  open,
}: Readonly<{
  sessionId: string;
  days: readonly string[];
  files: readonly StudentResourceView[];
  open: boolean;
}>) {
  return (
    <details className={styles.add} open={open || undefined}>
      <summary className="nivaa-button nivaa-button--secondary">
        Legg til programpunkt
      </summary>
      <form action={saveProgramItemAction} className={styles.form}>
        <input name="sessionId" type="hidden" value={sessionId} />
        <ProgramFields days={days} files={files} idPrefix="new" />
        <div className={styles.actions}>
          <button className="nivaa-button nivaa-button--primary" type="submit">
            Legg til
          </button>
        </div>
      </form>
    </details>
  );
}
