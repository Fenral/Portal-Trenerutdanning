"use client";

import { ChoiceField, TextField } from "@/components/ui/Field";
import { useActionState } from "react";

import { Status } from "@/components/ui/Status";
import { countLabel } from "@/lib/plural";

import {
  previewListAction,
  saveAttendanceAction,
  saveListAction,
  type ListPreviewState,
  type ListRow,
} from "./actions";
import type { YouthDriveParticipant } from "./data";
import styles from "./ungdomsdriven.module.css";

const STATUS: Readonly<
  Record<
    ListRow["status"],
    Readonly<{
      label: string;
      tone: "success" | "neutral" | "warning" | "error";
    }>
  >
> = {
  ikke_funnet: { label: "Ikke funnet", tone: "error" },
  mangler: { label: "Ikke på lista", tone: "warning" },
  ny: { label: "Ny", tone: "success" },
  uendret: { label: "Registrert", tone: "neutral" },
};
const ORDER = Object.keys(STATUS) as ListRow["status"][];

export function AttendanceForm({
  participants,
  year,
}: Readonly<{
  participants: readonly YouthDriveParticipant[];
  year: number;
}>) {
  const [state, action, pending] = useActionState(saveAttendanceAction, {
    message: null,
  });
  return (
    <form action={action} className={styles.form}>
      <input name="year" type="hidden" value={year} />
      <fieldset className={styles.people}>
        <legend>Kryss av for dem som møtte</legend>
        {participants.map((person) => (
          <div key={person.enrollmentId}>
            <input
              name="enrollmentId"
              type="hidden"
              value={person.enrollmentId}
            />
            <ChoiceField
              defaultChecked={person.present ?? true}
              name="present"
              value={person.enrollmentId}
            >
              <span>
                <strong>{person.name}</strong>
                <small>{person.courseTitle}</small>
              </span>
            </ChoiceField>
          </div>
        ))}
      </fieldset>
      {state.message ? (
        <p className="ds-validation-message" role="alert">
          {state.message}
        </p>
      ) : null}
      <button
        className="ds-button"
        data-variant="primary"
        disabled={pending}
        type="submit"
      >
        {pending ? "Lagrer …" : "Lagre oppmøte"}
      </button>
    </form>
  );
}

export function ListForm({ year }: Readonly<{ year: number }>) {
  const [preview, previewAction, reading] = useActionState<
    ListPreviewState,
    FormData
  >(previewListAction, { status: "idle" });
  const [saved, saveAction, saving] = useActionState(saveListAction, {
    message: null,
  });
  const rows =
    preview.status === "ready"
      ? [...preview.rows].sort(
          (left, right) =>
            ORDER.indexOf(left.status) - ORDER.indexOf(right.status),
        )
      : [];
  const count = (status: ListRow["status"]) =>
    rows.filter((row) => row.status === status).length;

  return (
    <>
      <form action={previewAction} className={styles.form}>
        <input name="year" type="hidden" value={year} />
        <TextField
          fieldClassName={styles.file}
          label="Excel-fil fra Checkin"
          accept=".xlsx"
          name="file"
          required
          type="file"
        />
        <button
          className="ds-button"
          data-variant="secondary"
          disabled={reading}
          type="submit"
        >
          {reading ? "Leser filen …" : "Forhåndsvis"}
        </button>
      </form>
      {preview.status === "error" ? (
        <p className="ds-validation-message" role="alert">
          {preview.message}
        </p>
      ) : null}
      {preview.status === "ready" ? (
        <form action={saveAction} className={styles.form}>
          <input name="year" type="hidden" value={year} />
          {preview.emails.map((email) => (
            <input key={email} name="email" type="hidden" value={email} />
          ))}
          <ul aria-label="Personene på lista" className={styles.preview}>
            {rows.map((row) => (
              <li key={`${row.status}-${row.email}`}>
                <span>
                  <strong>{row.name || row.email}</strong>
                  <small>
                    {row.courseTitle ??
                      `${row.email} er ikke på et Trener 1-kurs i ${year}`}
                  </small>
                </span>
                <Status tone={STATUS[row.status].tone}>
                  {STATUS[row.status].label}
                </Status>
              </li>
            ))}
          </ul>
          {preview.invalid > 0 ? (
            <p>
              {countLabel(preview.invalid, "rad", "rader")} uten gyldig e-post
              er hoppet over.
            </p>
          ) : null}
          {count("mangler") > 0 ? (
            <ChoiceField name="removeMissing" value="yes">
              <span>
                Fjern {count("mangler")} som ikke lenger står på lista
              </span>
            </ChoiceField>
          ) : null}
          {saved.message ? (
            <p className="ds-validation-message" role="alert">
              {saved.message}
            </p>
          ) : null}
          {count("ny") + count("mangler") > 0 ? (
            <button
              className="ds-button"
              data-variant="primary"
              disabled={saving}
              type="submit"
            >
              {saving ? "Lagrer …" : "Lagre lista"}
            </button>
          ) : (
            <p role="status">Ingen endringer å lagre.</p>
          )}
        </form>
      ) : null}
    </>
  );
}
