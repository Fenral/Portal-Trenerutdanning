"use client";

import Link from "next/link";
import { startTransition, useActionState, useState } from "react";

import { Status } from "@/components/ui/Status";
import {
  CourseRunFields,
  type FieldLocation,
} from "@/features/courses/CourseRunFields";
import {
  emptyCourseDraft,
  type CourseDraft,
  type FieldInstructor,
} from "@/features/courses/season";
import {
  arrangementIdFromFileName,
  normalizeArrangementId,
} from "@/features/import/arrangement";

import {
  createCourseRunAction,
  type CreateCourseState,
} from "../courses/new/actions";
import {
  commitCheckinImportAction,
  previewCheckinImportAction,
  type ImportCommitState,
  type ImportPreviewState,
} from "./actions";

import { countLabel } from "@/lib/plural";

import styles from "./page.module.css";

const statusLabels: Readonly<Record<string, string>> = {
  ny: "Ny",
  oppdater: "Oppdater",
  uendret: "Uendret",
  mulig_duplikat: "Mulig duplikat",
  avvist: "Avvist",
};

const statusTones: Readonly<
  Record<string, "success" | "info" | "neutral" | "warning" | "error">
> = {
  ny: "success",
  oppdater: "info",
  uendret: "neutral",
  mulig_duplikat: "warning",
  avvist: "error",
};

type CourseRunOption = Readonly<{
  id: string;
  title: string;
  arrangementId: string | null;
}>;

export function ImportForm({
  courseRuns,
  currentYear,
  initialCourseRunId = "",
  newCourse,
  instructors,
  locations,
}: Readonly<{
  courseRuns: readonly CourseRunOption[];
  currentYear: number;
  initialCourseRunId?: string;
  instructors: readonly FieldInstructor[];
  locations: readonly FieldLocation[];
  /** «Nytt kurs»: alt i ett steg, og deltakerlista kan komme senere. */
  newCourse?: CourseDraft;
}>) {
  const [state, formAction, pending] = useActionState<
    ImportPreviewState,
    FormData
  >(previewCheckinImportAction, { status: "idle" });
  const [commit, commitAction, committing] = useActionState<
    ImportCommitState,
    FormData
  >(commitCheckinImportAction, { status: "idle" });
  const [mode, setMode] = useState<"existing" | "new">(
    newCourse || courseRuns.length === 0 ? "new" : "existing",
  );
  const [courseRunId, setCourseRunId] = useState(initialCourseRunId);
  const [draft, setDraft] = useState(() => newCourse ?? emptyCourseDraft());
  const [arrangementId, setArrangementId] = useState("");
  const [hasFile, setHasFile] = useState(!newCourse);
  const [created, createAction, creating] = useActionState<
    CreateCourseState,
    FormData
  >(createCourseRunAction, { message: null });

  const selectedRun = courseRuns.find((run) => run.id === courseRunId);
  const normalizedArrangement = normalizeArrangementId(arrangementId);
  const arrangementMismatch =
    mode === "existing" &&
    selectedRun?.arrangementId &&
    normalizedArrangement &&
    selectedRun.arrangementId !== normalizedArrangement;
  const arrangementOwner =
    normalizedArrangement &&
    courseRuns.find(
      (run) =>
        run.arrangementId === normalizedArrangement &&
        (mode === "new" || run.id !== courseRunId),
    );

  return (
    <>
      <form
        action={hasFile ? formAction : createAction}
        className={styles.uploadForm}
        // React tømmer skjemaet etter en `action`. Da forsvant filen og valgt
        // kurssted etter en feil, så innsendingen gjøres her i stedet.
        onSubmit={(event) => {
          event.preventDefault();
          const data = new FormData(event.currentTarget);
          startTransition(() =>
            hasFile ? formAction(data) : createAction(data),
          );
        }}
      >
        <input name="mode" type="hidden" value={mode} />
        <fieldset className={styles.modeChoice} hidden={Boolean(newCourse)}>
          <legend className="nivaa-sr-only">Hvor skal deltakerne?</legend>
          <label className="nivaa-check">
            <input
              checked={mode === "existing"}
              disabled={courseRuns.length === 0}
              name="import-mode"
              onChange={() => setMode("existing")}
              type="radio"
            />
            <span>Kurs som finnes</span>
          </label>
          <label className="nivaa-check">
            <input
              checked={mode === "new"}
              name="import-mode"
              onChange={() => setMode("new")}
              type="radio"
            />
            <span>Nytt kurs</span>
          </label>
        </fieldset>

        {mode === "existing" ? (
          <div className={styles.field}>
            <label htmlFor="import-run">Kurs</label>
            <select
              id="import-run"
              name="courseRunId"
              onChange={(event) => setCourseRunId(event.target.value)}
              required
              value={courseRunId}
            >
              <option value="">Velg kurs</option>
              {courseRuns.map((run) => (
                <option key={run.id} value={run.id}>
                  {run.title}
                  {run.arrangementId ? ` · arr. ${run.arrangementId}` : ""}
                </option>
              ))}
            </select>
          </div>
        ) : (
          <div className={styles.newCourse}>
            <input name="course" type="hidden" value={JSON.stringify(draft)} />
            <CourseRunFields
              currentYear={currentYear}
              idPrefix={newCourse ? "course" : "import-course"}
              instructors={instructors}
              locations={locations}
              onChange={setDraft}
              value={draft}
            />
            {newCourse ? (
              <h2 className={styles.stepTitle}>Deltakere</h2>
            ) : (
              <p className={styles.hintText}>
                Kurset opprettes først når du bekrefter importen.
              </p>
            )}
          </div>
        )}

        <div className={styles.fileRow}>
          <div className={styles.field}>
            <label htmlFor="import-file">
              {newCourse ? "Deltakerliste (Excel)" : "Excel-fil"}
            </label>
            <input
              accept=".xlsx"
              id="import-file"
              name="file"
              onChange={(event) => {
                const name = event.target.files?.[0]?.name;
                if (newCourse) setHasFile(Boolean(name));
                if (name)
                  setArrangementId(arrangementIdFromFileName(name) ?? "");
              }}
              required={!newCourse}
              type="file"
            />
          </div>

          <div
            className={`${styles.field} ${styles.narrowField}`}
            hidden={!hasFile}
          >
            <label htmlFor="import-arrangement">Arrangements-ID</label>
            <input
              aria-describedby="import-arrangement-hint"
              id="import-arrangement"
              inputMode="numeric"
              maxLength={12}
              name="arrangementId"
              onChange={(event) => setArrangementId(event.target.value)}
              pattern="[0-9]*"
              value={arrangementId}
            />
          </div>
        </div>
        <p className={styles.hintText} id="import-arrangement-hint">
          {hasFile
            ? "Arrangements-ID hentes fra filnavnet."
            : "Lista kan også lastes opp senere."}
        </p>

        {arrangementMismatch ? (
          <p className={styles.warning} role="alert">
            «{selectedRun.title}» er koblet til arrangement{" "}
            {selectedRun.arrangementId}, men filen ser ut til å gjelde{" "}
            {normalizedArrangement}. Sjekk at du har valgt riktig kurs.
          </p>
        ) : arrangementOwner ? (
          <p className={styles.warning} role="alert">
            Arrangement {normalizedArrangement} er allerede koblet til «
            {arrangementOwner.title}».
          </p>
        ) : null}

        <button
          className="nivaa-button nivaa-button--primary"
          disabled={pending || creating}
          type="submit"
        >
          {creating
            ? "Oppretter …"
            : pending
              ? "Leser filen …"
              : !hasFile
                ? "Opprett"
                : newCourse
                  ? "Se over deltakerne"
                  : "Forhåndsvis"}
        </button>
        {created.message ? (
          <p className={styles.error} role="alert">
            Kurset ble ikke opprettet. {created.message}
          </p>
        ) : null}
      </form>

      {/* Inline handlingsstatus uten layoutskift (VIS-07). */}
      <p aria-live="polite" className={styles.liveStatus}>
        {pending
          ? "Leser filen …"
          : state.status === "ready"
            ? `Lest ${state.fileName}: ${state.rows.length} rader.`
            : ""}
      </p>

      {state.status === "error" ? (
        <p className={styles.error} role="alert">
          <span aria-hidden="true">⚠</span> {state.message}
        </p>
      ) : null}

      {state.status === "ready" ? (
        <section aria-labelledby="preview-title" className={styles.preview}>
          <h2 id="preview-title">
            Forhåndsvisning · {state.courseTitle}
            {state.courseDraft ? " (nytt kurs)" : ""}
            {state.arrangementId ? ` · arr. ${state.arrangementId}` : ""}
          </h2>

          <ul className={styles.counts}>
            {Object.entries(state.counts).map(([key, value]) => (
              <li key={key}>
                <Status tone={statusTones[key] ?? "neutral"}>
                  {`${value} ${statusLabels[key] ?? key}`}
                </Status>
              </li>
            ))}
          </ul>

          {state.missingPhoneColumn ? (
            <p className={styles.warning} role="alert">
              Filen har ingen kolonne for mobil. Deltakerne meldes på uten
              nummer.
            </p>
          ) : null}
          {state.missingDiploma > 0 ? (
            <p className={styles.warning} role="alert">
              {countLabel(
                state.missingDiploma,
                "deltaker mangler diplom fra nivået under",
                "deltakere mangler diplom fra nivået under",
              )}
              . De meldes på likevel. Er nivået fullført før portalen,
              registrerer du det på personen under Brukere.
            </p>
          ) : null}
          {state.clubFromInvoice ? (
            <p className={styles.hintText}>
              Klubben er hentet fra Fakturamottaker der klubbfeltet er tomt.
            </p>
          ) : null}
          {state.unreadColumns.length > 0 ? (
            <p className={styles.hintText}>
              Leses ikke: {state.unreadColumns.join(", ")}.
            </p>
          ) : null}

          {state.withoutEmail.length > 0 ? (
            <div className={styles.warning} role="alert">
              <strong>
                {countLabel(
                  state.withoutEmail.length,
                  "deltaker mangler riktig e-post og blir ikke meldt på",
                  "deltakere mangler riktig e-post og blir ikke meldt på",
                )}
              </strong>
              <ul>
                {state.withoutEmail.map((row) => (
                  <li key={row.sheetRow}>
                    {row.name}, rad {row.sheetRow}
                  </li>
                ))}
              </ul>
              Rett e-posten i Excel og last opp lista på nytt. De andre kan
              importeres nå.
            </div>
          ) : null}

          <div
            className={styles.tableScroll}
            role="region"
            aria-label="Rader i filen"
            tabIndex={0}
          >
            <table className={styles.table}>
              <caption className="nivaa-sr-only">
                Rad for rad: hva importen ville gjort med hver deltaker.
              </caption>
              <thead>
                <tr>
                  <th scope="col">Rad</th>
                  <th scope="col">Status</th>
                  <th scope="col">Navn</th>
                  <th scope="col">E-post</th>
                  <th scope="col">Mobil</th>
                  <th scope="col">Klubb</th>
                  <th scope="col">Kontaktperson i praksis</th>
                  <th scope="col">Merknad</th>
                </tr>
              </thead>
              <tbody>
                {state.rows.map((row) => (
                  <tr key={row.sheetRow}>
                    <td>{row.sheetRow}</td>
                    <td>
                      <Status tone={statusTones[row.status] ?? "neutral"}>
                        {statusLabels[row.status] ?? row.status}
                      </Status>
                    </td>
                    <td>{row.name}</td>
                    <td>{row.email}</td>
                    <td>{row.phone}</td>
                    <td>{row.club}</td>
                    <td>{row.mentor}</td>
                    <td data-flagged={row.flagged || undefined}>
                      {row.flagged ? <span aria-hidden="true">⚠ </span> : null}
                      {row.detail}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {commit.status === "done" ? (
            <p className={styles.doneNote} role="status">
              <span aria-hidden="true">✓</span>
              <span>
                {commit.courseCreated
                  ? `Kurset «${state.courseTitle}» er opprettet. `
                  : ""}
                Importen er gjennomført:{" "}
                {countLabel(commit.created, "ny deltaker", "nye deltakere")},{" "}
                {commit.updated} oppdatert, {commit.enrolled} meldt på kurset.{" "}
                {commit.welcomed === null
                  ? "Velkomst-e-posten ble ikke sendt. Send den fra hver deltaker på kurset. "
                  : commit.welcomed > 0
                    ? "Velkomst-e-posten er på vei. "
                    : ""}
                {commit.teachersGranted
                  ? ""
                  : "Kurslærerne fikk ikke tilgang, så legg dem til på kurssiden. "}
                {commit.materialCopied
                  ? ""
                  : "Program og presentasjoner ble ikke kopiert, så legg dem inn under «Samlinger». "}
                <Link href={`/admin/courses/${commit.courseRunId}`}>
                  Gå til kurset
                </Link>
              </span>
            </p>
          ) : (
            <form action={commitAction} className={styles.commitForm}>
              <input
                name="courseRunId"
                type="hidden"
                value={state.courseRunId}
              />
              <input name="course" type="hidden" value={state.courseDraft} />
              <input
                name="arrangementId"
                type="hidden"
                value={state.arrangementId}
              />
              <input name="payload" type="hidden" value={state.payload} />
              <input name="contacts" type="hidden" value={state.contacts} />
              <p className={styles.pendingNote} role="note">
                <strong>Ingenting er lagret ennå.</strong> Bare nye og endrede
                deltakere lagres.
              </p>
              <label className={`nivaa-check ${styles.confirmCheck}`}>
                <input
                  className="nivaa-checkbox"
                  name="confirm"
                  required
                  type="checkbox"
                  value="yes"
                />
                <span>Jeg har sett gjennom listen.</span>
              </label>
              <label className={`nivaa-check ${styles.confirmCheck}`}>
                <input
                  className="nivaa-checkbox"
                  defaultChecked={state.welcomeByDefault}
                  key={state.payload}
                  name="welcome"
                  type="checkbox"
                  value="yes"
                />
                <span>
                  Send velkomst-e-post til de nye
                  {state.contactCount > 0 ? " og klubbkontakten" : ""}
                </span>
              </label>
              <button
                className="nivaa-button nivaa-button--primary"
                disabled={committing}
                type="submit"
              >
                {committing
                  ? "Lagrer …"
                  : newCourse
                    ? "Opprett kurset"
                    : "Importer"}
              </button>
              {commit.status === "error" ? (
                <p className={styles.error} role="alert">
                  <span aria-hidden="true">⚠</span> {commit.message}
                  {commit.courseRunId ? (
                    <>
                      {" "}
                      <Link href={`/admin/courses/${commit.courseRunId}`}>
                        Gå til kurset
                      </Link>
                    </>
                  ) : null}
                </p>
              ) : null}
            </form>
          )}
        </section>
      ) : null}
    </>
  );
}
