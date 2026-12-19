"use client";

import { useActionState } from "react";

import { Status } from "@/components/ui/Status";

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

export function ImportForm({
  courseRuns,
}: Readonly<{ courseRuns: readonly { id: string; title: string }[] }>) {
  const [state, formAction, pending] = useActionState<
    ImportPreviewState,
    FormData
  >(previewCheckinImportAction, { status: "idle" });
  const [commit, commitAction, committing] = useActionState<
    ImportCommitState,
    FormData
  >(commitCheckinImportAction, { status: "idle" });

  return (
    <>
      <form action={formAction} className={styles.uploadForm}>
        <div className={styles.field}>
          <label htmlFor="import-run">Kursgjennomføring</label>
          <select id="import-run" name="courseRunId" required>
            <option value="">Velg kursgjennomføring</option>
            {courseRuns.map((run) => (
              <option key={run.id} value={run.id}>
                {run.title}
              </option>
            ))}
          </select>
        </div>

        <div className={styles.field}>
          <label htmlFor="import-file">Excel-fil fra Checkin</label>
          <input
            accept=".xlsx"
            id="import-file"
            name="file"
            required
            type="file"
          />
        </div>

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
          <h2 id="preview-title">Forhåndsvisning · {state.courseTitle}</h2>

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
              <span aria-hidden="true">✓</span> Importen er gjennomført:{" "}
              {countLabel(commit.created, "ny deltaker", "nye deltakere")},{" "}
              {commit.updated} oppdatert, {commit.enrolled} meldt på kurset.
              Kjører du samme fil igjen, vil alt stå som «Uendret».
            </p>
          ) : (
            <form action={commitAction} className={styles.commitForm}>
              <input
                name="courseRunId"
                type="hidden"
                value={state.courseRunId}
              />
              <input name="payload" type="hidden" value={state.payload} />
              <p className={styles.pendingNote} role="note">
                <strong>Ingenting er lagret ennå.</strong> Bekreft under for å
                opprette de nye deltakerne og oppdatere de endrede. Rader merket
                «Uendret», «Mulig duplikat» og «Avvist» røres ikke.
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
                </p>
              ) : null}
            </form>
          )}
        </section>
      ) : null}
    </>
  );
}
