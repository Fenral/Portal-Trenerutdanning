"use client";

import { useActionState, useState } from "react";

import {
  CourseRunFields,
  type FieldLead,
  type FieldLocation,
} from "@/features/courses/CourseRunFields";
import type { CourseDraft } from "@/features/courses/season";

import { createCourseRunAction, type CreateCourseState } from "./actions";
import styles from "./page.module.css";

export function NewCourseForm({
  initialDraft,
  leads,
  locations,
  currentYear,
}: Readonly<{
  initialDraft: CourseDraft;
  leads: readonly FieldLead[];
  locations: readonly FieldLocation[];
  currentYear: number;
}>) {
  const [draft, setDraft] = useState(initialDraft);
  const [state, formAction, pending] = useActionState<
    CreateCourseState,
    FormData
  >(createCourseRunAction, { message: null });

  return (
    <form action={formAction} className={styles.form}>
      <input name="course" type="hidden" value={JSON.stringify(draft)} />
      {state.message ? (
        <p className={styles.error} role="alert">
          Kurset ble ikke opprettet. {state.message}
        </p>
      ) : null}

      <CourseRunFields
        currentYear={currentYear}
        leads={leads}
        locations={locations}
        onChange={setDraft}
        value={draft}
      />

      <div className={styles.actions}>
        <span>Kurset opprettes som utkast.</span>
        <button
          className="nivaa-button nivaa-button--primary"
          disabled={pending}
          type="submit"
        >
          {pending ? "Oppretter …" : "Opprett kursgjennomføring"}
        </button>
      </div>
    </form>
  );
}
