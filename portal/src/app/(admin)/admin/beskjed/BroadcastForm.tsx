"use client";

import { ChoiceField, TextField, TextareaField } from "@/components/ui/Field";
import { useActionState, useState } from "react";

import { postToCoursesAction, type BroadcastState } from "./actions";
import styles from "./page.module.css";

export type BroadcastGroup = Readonly<{
  id: string;
  title: string;
  /** Avsluttede kurs ligger ett klikk inn. */
  folded: boolean;
  courses: readonly Readonly<{ id: string; label: string; count: string }>[];
}>;

export function BroadcastForm({
  contactInfo,
  groups,
  initialCourseRunId,
}: Readonly<{
  contactInfo: string;
  groups: readonly BroadcastGroup[];
  /** Kurset administratoren kom fra. */
  initialCourseRunId: string | null;
}>) {
  const [state, formAction, pending] = useActionState<BroadcastState, FormData>(
    postToCoursesAction,
    { message: null, values: { contactInfo } },
  );
  const [chosen, setChosen] = useState<ReadonlySet<string>>(
    new Set(initialCourseRunId ? [initialCourseRunId] : []),
  );
  const [email, setEmail] = useState(true);

  function choose(ids: readonly string[], on: boolean) {
    const next = new Set(chosen);
    for (const id of ids) {
      if (on) next.add(id);
      else next.delete(id);
    }
    setChosen(next);
  }

  function courseList(group: BroadcastGroup) {
    const ids = group.courses.map((course) => course.id);
    return (
      <>
        {ids.length > 1 ? (
          <ChoiceField
            checked={ids.every((id) => chosen.has(id))}
            onChange={(event) => choose(ids, event.target.checked)}
          >
            <strong>
              Velg alle<span className="nivaa-sr-only"> {group.title}</span>
            </strong>
          </ChoiceField>
        ) : null}
        {group.courses.map((course) => (
          <ChoiceField
            key={course.id}
            checked={chosen.has(course.id)}
            name="kurs"
            onChange={(event) => choose([course.id], event.target.checked)}
            value={course.id}
          >
            <span>
              {course.label} <small>{course.count}</small>
            </span>
          </ChoiceField>
        ))}
      </>
    );
  }

  return (
    <form action={formAction} className={styles.form}>
      <div className={styles.courses}>
        <h2>Kurs</h2>
        {groups.map((group) =>
          group.folded ? (
            <details
              className="ds-details"
              key={group.id}
              open={
                group.courses.some(
                  (course) => course.id === initialCourseRunId,
                ) || undefined
              }
            >
              <summary>{group.title}</summary>
              <div className={styles.group}>{courseList(group)}</div>
            </details>
          ) : (
            <fieldset className={styles.group} key={group.id}>
              <legend>{group.title}</legend>
              {courseList(group)}
            </fieldset>
          ),
        )}
      </div>

      <div className={styles.message}>
        <h2>Beskjed</h2>
        <TextField
          label="Tittel"
          defaultValue={state.values.title}
          id="broadcast-title"
          maxLength={120}
          name="title"
          required
        />
        <TextareaField
          label="Tekst"
          defaultValue={state.values.body}
          id="broadcast-body"
          maxLength={4000}
          name="body"
          rows={6}
        />
        <details>
          <summary>Flere valg</summary>
          <TextField
            label="Vises til og med"
            defaultValue={state.values.visibleUntil}
            id="broadcast-until"
            name="visibleUntil"
            type="date"
          />
          <TextField
            label="Lenke"
            defaultValue={state.values.linkUrl}
            id="broadcast-link"
            name="linkUrl"
            pattern="https://.+"
            placeholder="https://"
            type="url"
          />
        </details>
        <ChoiceField
          checked={email}
          name="email"
          onChange={(event) => setEmail(event.target.checked)}
        >
          <span>Send også på e-post</span>
        </ChoiceField>
        {email ? (
          <TextField
            label="Kontaktinfo"
            hint="Står i e-posten, som ikke kan besvares."
            aria-describedby="broadcast-contact-help"
            defaultValue={state.values.contactInfo}
            id="broadcast-contact"
            maxLength={200}
            minLength={3}
            name="contactInfo"
            required
          />
        ) : null}
        {state.message ? (
          <p className="ds-validation-message" role="alert">
            {state.message}
          </p>
        ) : null}
        <button
          className="ds-button"
          data-variant="primary"
          disabled={pending || chosen.size === 0}
          type="submit"
        >
          {pending
            ? "Sender …"
            : chosen.size === 0
              ? "Send"
              : `Send til ${chosen.size} kurs`}
        </button>
      </div>
    </form>
  );
}
