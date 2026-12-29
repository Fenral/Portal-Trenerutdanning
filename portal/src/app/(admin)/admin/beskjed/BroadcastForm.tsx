"use client";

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
          <label className="nivaa-check">
            <input
              checked={ids.every((id) => chosen.has(id))}
              className="nivaa-checkbox"
              onChange={(event) => choose(ids, event.target.checked)}
              type="checkbox"
            />
            <strong>
              Velg alle<span className="nivaa-sr-only"> {group.title}</span>
            </strong>
          </label>
        ) : null}
        {group.courses.map((course) => (
          <label className="nivaa-check" key={course.id}>
            <input
              checked={chosen.has(course.id)}
              className="nivaa-checkbox"
              name="kurs"
              onChange={(event) => choose([course.id], event.target.checked)}
              type="checkbox"
              value={course.id}
            />
            <span>
              {course.label} <small>{course.count}</small>
            </span>
          </label>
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
              className="nivaa-fold"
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
        <label htmlFor="broadcast-title">
          Tittel
          <input
            defaultValue={state.values.title}
            id="broadcast-title"
            maxLength={120}
            name="title"
            required
          />
        </label>
        <label htmlFor="broadcast-body">
          Tekst
          <textarea
            defaultValue={state.values.body}
            id="broadcast-body"
            maxLength={4000}
            name="body"
            rows={6}
          />
        </label>
        <details>
          <summary>Flere valg</summary>
          <label htmlFor="broadcast-until">
            Vises til og med
            <input
              defaultValue={state.values.visibleUntil}
              id="broadcast-until"
              name="visibleUntil"
              type="date"
            />
          </label>
          <label htmlFor="broadcast-link">
            Lenke
            <input
              defaultValue={state.values.linkUrl}
              id="broadcast-link"
              name="linkUrl"
              pattern="https://.+"
              placeholder="https://"
              type="url"
            />
          </label>
        </details>
        <label className="nivaa-check">
          <input
            checked={email}
            className="nivaa-checkbox"
            name="email"
            onChange={(event) => setEmail(event.target.checked)}
            type="checkbox"
          />
          <span>Send også på e-post</span>
        </label>
        {email ? (
          <label htmlFor="broadcast-contact">
            Kontaktinfo
            <input
              aria-describedby="broadcast-contact-help"
              defaultValue={state.values.contactInfo}
              id="broadcast-contact"
              maxLength={200}
              minLength={3}
              name="contactInfo"
              required
            />
            <small id="broadcast-contact-help">
              Står i e-posten, som ikke kan besvares.
            </small>
          </label>
        ) : null}
        {state.message ? (
          <p className={styles.error} role="alert">
            {state.message}
          </p>
        ) : null}
        <button
          className="nivaa-button nivaa-button--primary"
          disabled={pending || chosen.size === 0}
          type="submit"
        >
          {pending
            ? "Sender …"
            : chosen.size === 0
              ? "Velg kurs først"
              : `Send til ${chosen.size} kurs`}
        </button>
      </div>
    </form>
  );
}
