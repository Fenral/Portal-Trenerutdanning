import { ContactLinks } from "@/components/ui/ContactLinks";
import {
  ChoiceField,
  SelectField,
  TextField,
  TextareaField,
} from "@/components/ui/Field";
import type { StudentResourceView } from "@/features/content/student-data";
import type { ProgramItemView } from "@/features/learning/StudentSessions";
import type { SessionLecturer } from "@/features/learning/session-people";
import type { SessionPresentation } from "@/features/learning/session-presentations";
import { programDayLabel } from "@/features/learning/session-program";

import {
  deleteLecturerAction,
  deleteProgramItemAction,
  saveLecturerAction,
  savePresentationAction,
  saveProgramItemAction,
  saveSessionNoteAction,
} from "./actions";
import styles from "./editors.module.css";

/** Samlingen skjemaet gjelder, og siden det går tilbake til. */
type SessionTarget = Readonly<{
  sessionId: string;
  /** Satt på administratorens side; uten den er det kurslærerens. */
  adminCourseRunId?: string;
}>;

function SessionFields({ sessionId, adminCourseRunId }: SessionTarget) {
  return (
    <>
      <input name="sessionId" type="hidden" value={sessionId} />
      {adminCourseRunId ? (
        <input name="adminCourseRunId" type="hidden" value={adminCourseRunId} />
      ) : null}
    </>
  );
}

/** Friteksten i Informasjon, redigert rett på samlingssiden. */
export function NoteEditor({
  target,
  body,
}: Readonly<{ target: SessionTarget; body: string }>) {
  return (
    <details className={styles.inline}>
      <summary>
        {body ? "Endre" : "Skriv"}
        <span className="nivaa-sr-only"> tekst til deltakerne</span>
      </summary>
      <form action={saveSessionNoteAction} className={styles.form}>
        <SessionFields {...target} />
        <TextareaField
          label="Tekst til deltakerne"
          defaultValue={body}
          id="session-note"
          maxLength={4000}
          name="body"
          placeholder="Oppmøtested, utstyr, mat, overnatting"
          rows={5}
        />
        <div className={styles.actions}>
          <button className="ds-button" data-variant="secondary" type="submit">
            Lagre
          </button>
        </div>
      </form>
    </details>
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
        <SelectField
          label="Dag"
          defaultValue={item?.day ?? days[0]}
          id={`${idPrefix}-day`}
          name="day"
        >
          {days.map((day) => (
            <option key={day} value={day}>
              {programDayLabel(day)}
            </option>
          ))}
        </SelectField>
        <TextField
          label="Fra"
          defaultValue={item?.startTime ?? ""}
          id={`${idPrefix}-start`}
          name="startTime"
          required
          step={300}
          type="time"
        />
        <TextField
          label="Til"
          defaultValue={item?.endTime ?? ""}
          id={`${idPrefix}-end`}
          name="endTime"
          step={300}
          type="time"
        />
      </div>
      <TextField
        label="Hva skjer"
        defaultValue={item?.title ?? ""}
        id={`${idPrefix}-title`}
        maxLength={120}
        name="title"
        required
      />
      <TextField
        label="Notat"
        defaultValue={item?.note ?? ""}
        id={`${idPrefix}-note`}
        maxLength={300}
        name="note"
      />
      <div className={styles.row}>
        <TextField
          label="Lenke"
          defaultValue={item?.linkUrl ?? ""}
          id={`${idPrefix}-link`}
          inputMode="url"
          name="linkUrl"
          placeholder="https://"
        />
        {files.length ? (
          <SelectField
            label="Fil"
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
          </SelectField>
        ) : null}
      </div>
    </>
  );
}

/** «Endre» og «Slett» under hvert programpunkt. */
export function ProgramItemEditor({
  target,
  item,
  days,
  files,
}: Readonly<{
  target: SessionTarget;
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
        <SessionFields {...target} />
        <input name="itemId" type="hidden" value={item.id} />
        <ProgramFields
          days={days}
          files={files}
          idPrefix={`item-${item.id}`}
          item={item}
        />
        <div className={styles.actions}>
          <button className="ds-button" data-variant="primary" type="submit">
            Lagre
          </button>
        </div>
      </form>
      <form action={deleteProgramItemAction} className={styles.deleteForm}>
        <SessionFields {...target} />
        <input name="itemId" type="hidden" value={item.id} />
        <button className="ds-button" data-variant="tertiary" type="submit">
          Slett
        </button>
      </form>
    </details>
  );
}

export function ProgramAddForm({
  target,
  days,
  files,
}: Readonly<{
  target: SessionTarget;
  days: readonly string[];
  files: readonly StudentResourceView[];
}>) {
  return (
    <details className={styles.add}>
      <summary className="ds-button" data-variant="secondary">
        Nytt punkt
      </summary>
      <form action={saveProgramItemAction} className={styles.form}>
        <SessionFields {...target} />
        <ProgramFields days={days} files={files} idPrefix="new" />
        <div className={styles.actions}>
          <button className="ds-button" data-variant="primary" type="submit">
            Legg til
          </button>
        </div>
      </form>
    </details>
  );
}

function LecturerForm({
  target,
  lecturer,
}: Readonly<{ target: SessionTarget; lecturer?: SessionLecturer }>) {
  const id = (name: string) => `lecturer-${lecturer?.id ?? "new"}-${name}`;
  return (
    <form action={saveLecturerAction} className={styles.form}>
      <SessionFields {...target} />
      <input name="lecturerId" type="hidden" value={lecturer?.id ?? ""} />
      <TextField
        label="Navn"
        defaultValue={lecturer?.name ?? ""}
        id={id("name")}
        maxLength={120}
        minLength={2}
        name="name"
        required
      />
      <div className={styles.consent}>
        <ChoiceField
          defaultChecked={lecturer?.contactConsent ?? false}
          name="consent"
        >
          Har sagt ja til å dele kontaktinfo
        </ChoiceField>
        <div className={styles.row}>
          <TextField
            label="Mobil"
            defaultValue={lecturer?.phone ?? ""}
            id={id("phone")}
            inputMode="tel"
            maxLength={20}
            name="phone"
            type="tel"
          />
          <TextField
            label="E-post"
            defaultValue={lecturer?.email ?? ""}
            id={id("email")}
            maxLength={254}
            name="email"
            type="email"
          />
        </div>
      </div>
      <div className={styles.actions}>
        <button className="ds-button" data-variant="primary" type="submit">
          {lecturer ? "Lagre" : "Legg til"}
        </button>
      </div>
    </form>
  );
}

/** Undervisere på samlingen. De har ikke innlogging. */
export function LecturerPanel({
  target,
  lecturers,
}: Readonly<{
  target: SessionTarget;
  lecturers: readonly SessionLecturer[];
}>) {
  return (
    <section aria-labelledby="lecturers-title">
      <h2 className={styles.panelTitle} id="lecturers-title">
        Undervisere
      </h2>
      {lecturers.length ? (
        <ul className={styles.people}>
          {lecturers.map((lecturer) => (
            <li key={lecturer.id}>
              <ContactLinks
                email={lecturer.email}
                name={lecturer.name}
                phone={lecturer.phone}
              />
              <details className={styles.inline}>
                <summary>
                  Endre<span className="nivaa-sr-only"> {lecturer.name}</span>
                </summary>
                <LecturerForm lecturer={lecturer} target={target} />
                <form
                  action={deleteLecturerAction}
                  className={styles.deleteForm}
                >
                  <SessionFields {...target} />
                  <input name="lecturerId" type="hidden" value={lecturer.id} />
                  <button
                    className="ds-button"
                    data-variant="tertiary"
                    type="submit"
                  >
                    Slett
                    <span className="nivaa-sr-only"> {lecturer.name}</span>
                  </button>
                </form>
              </details>
            </li>
          ))}
        </ul>
      ) : null}
      <details className={styles.add}>
        <summary className="ds-button" data-variant="secondary">
          Ny underviser
        </summary>
        <LecturerForm target={target} />
      </details>
    </section>
  );
}

/** Presentasjonslenken på samlingen, og om deltakerne ser den. */
export function PresentationPanel({
  target,
  presentation,
  defaultUrl,
}: Readonly<{
  target: SessionTarget;
  presentation: SessionPresentation;
  defaultUrl: string | null;
}>) {
  const state = !presentation.url
    ? "Ingen lenke"
    : presentation.visible
      ? "Vises for deltakerne"
      : "Skjult for deltakerne";
  return (
    <section aria-labelledby="presentation-title">
      <h2 className={styles.panelTitle} id="presentation-title">
        Presentasjon
      </h2>
      <p className={styles.state}>{state}</p>
      <details className={styles.inline}>
        <summary>
          {presentation.url ? "Endre" : "Legg til"}
          <span className="nivaa-sr-only"> presentasjon</span>
        </summary>
        <form action={savePresentationAction} className={styles.form}>
          <SessionFields {...target} />
          <input name="defaultUrl" type="hidden" value={defaultUrl ?? ""} />
          <TextField
            label="Lenke"
            defaultValue={presentation.url ?? ""}
            hint={defaultUrl ? "Tomt felt gir standardlenken" : undefined}
            id="presentation-url"
            inputMode="url"
            maxLength={500}
            name="url"
            placeholder="https://"
          />
          <ChoiceField defaultChecked={presentation.visible} name="visible">
            Vis for deltakerne
          </ChoiceField>
          <div className={styles.actions}>
            <button className="ds-button" data-variant="primary" type="submit">
              Lagre
            </button>
          </div>
        </form>
      </details>
    </section>
  );
}
