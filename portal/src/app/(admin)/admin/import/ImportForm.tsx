"use client";

import Link from "next/link";
import { useActionState, useState } from "react";

import { Status } from "@/components/ui/Status";
import {
  CourseRunFields,
  type FieldLead,
  type FieldLocation,
} from "@/features/courses/CourseRunFields";
import { emptyCourseDraft } from "@/features/courses/season";
import {
  arrangementIdFromFileName,
  normalizeArrangementId,
} from "@/features/import/arrangement";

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
  leads,
  locations,
}: Readonly<{
  courseRuns: readonly CourseRunOption[];
  currentYear: number;
  initialCourseRunId?: string;
  leads: readonly FieldLead[];
  locations: readonly FieldLocation[];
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
    courseRuns.length === 0 ? "new" : "existing",
  );
  const [courseRunId, setCourseRunId] = useState(initialCourseRunId);
  const [draft, setDraft] = useState(() => emptyCourseDraft());
  const [arrangementId, setArrangementId] = useState("");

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
      <form action={formAction} className={styles.uploadForm}>
        <input name="mode" type="hidden" value={mode} />
        <fieldset className={styles.modeChoice}>
          <legend>Hvor skal deltakerne?</legend>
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
            <label htmlFor="import-run">Kursgjennomføring</label>
            <select
              id="import-run"
              name="courseRunId"
              onChange={(event) => setCourseRunId(event.target.value)}
              required
              value={courseRunId}
            >
              <option value="">Velg kursgjennomføring</option>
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
              idPrefix="import-course"
              leads={leads}
              locations={locations}
              onChange={setDraft}
              value={draft}
            />
            <p className={styles.hintText}>
              Kurset opprettes først når du bekrefter importen.
            </p>
          </div>
        )}

        <div className={styles.fileRow}>
          <div className={styles.field}>
            <label htmlFor="import-file">Excel-fil fra Checkin</label>
            <input
              accept=".xlsx"
              id="import-file"
              name="file"
              onChange={(event) => {
                const name = event.target.files?.[0]?.name;
                if (name)
                  setArrangementId(arrangementIdFromFileName(name) ?? "");
              }}
              required
              type="file"
            />
          </div>

          <div className={`${styles.field} ${styles.narrowField}`}>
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
          Hentes fra filnavnet (attendees-215478-… gir 215478). Rett den hvis
          den er feil, eller la feltet stå tomt.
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
          disabled={pending}
          type="submit"
        >
          {pending ? "Leser filen …" : "Vis hva importen gjør"}
        </button>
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
                  <th scope="col">Klubb</th>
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
                    <td>{row.club}</td>
                    <td>{row.detail}</td>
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
                {commit.updated} oppdatert, {commit.enrolled} meldt på kurset.
                Kjører du samme fil igjen, vil alt stå som «Uendret».{" "}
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
              <p className={styles.pendingNote} role="note">
                <strong>Ingenting er lagret ennå.</strong> Bekreft under for å{" "}
                {state.courseDraft
                  ? "opprette kurset, de nye deltakerne og oppdatere de endrede."
                  : "opprette de nye deltakerne og oppdatere de endrede."}{" "}
                Rader merket «Uendret», «Mulig duplikat» og «Avvist» røres ikke.
              </p>
              <label className={`nivaa-check ${styles.confirmCheck}`}>
                <input
                  className="nivaa-checkbox"
                  name="confirm"
                  required
                  type="checkbox"
                  value="yes"
                />
                <span>
                  Jeg har sett gjennom listen og vil gjennomføre importen.
                </span>
              </label>
              <button
                className="nivaa-button nivaa-button--primary"
                disabled={committing}
                type="submit"
              >
                {committing ? "Gjennomfører …" : "Gjennomfør importen"}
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
