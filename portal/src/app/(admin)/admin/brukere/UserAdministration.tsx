"use client";

import Link from "next/link";
import {
  useActionState,
  useId,
  useMemo,
  useState,
  type ReactNode,
} from "react";

import { Button } from "@/components/ui/Button";
import type { IssuedCredential } from "@/features/access/accounts/admin-accounts";
import {
  PEOPLE_LOGIN_LABEL,
  PEOPLE_ROLE_LABEL,
  type CourseOption,
  type PeopleFilter,
  type PersonRow,
} from "@/features/access/accounts/list-people";
import { missingDiplomaText } from "@/features/courses/previous-level";

import {
  addPersonAction,
  issueCourseLoginsAction,
  issueLoginAction,
  setLoginActiveAction,
  updatePersonAction,
  type AccountActionState,
} from "./actions";
import styles from "./page.module.css";

const idle: AccountActionState = {
  status: "idle",
  message: "",
  credentials: [],
};

type Props = Readonly<{
  people: readonly PersonRow[];
  courses: readonly CourseOption[];
  filter: PeopleFilter;
  /** «Viser 1–50 av 276 personer», eller tom når lista er tom. */
  summary: string;
  /** Sendes lenkene på e-post, eller må administratoren sende dem selv? */
  mailConfigured: boolean;
}>;

const loginLabel: Readonly<Record<PersonRow["login"], string>> = {
  none: "Ingen innlogging",
  active: "Kan logge inn",
  blocked: "Sperret",
};

function csvCell(value: string): string {
  // Regneark tolker celler som starter med = + - @ som formler.
  const guarded = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return `"${guarded.replaceAll('"', '""')}"`;
}

const dateFormatter = new Intl.DateTimeFormat("nb-NO", {
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: "Europe/Oslo",
});

function linkFor(origin: string, credential: IssuedCredential): string {
  return `${origin}/ny-tilgang?kode=${credential.loginToken}`;
}

function credentialsCsv(
  origin: string,
  credentials: readonly IssuedCredential[],
): string {
  const rows = [
    ["Navn", "Brukernavn (e-post)", "Personlig lenke", "Lenken virker til"],
    ...credentials.map((credential) => [
      credential.displayName,
      credential.email,
      linkFor(origin, credential),
      dateFormatter.format(new Date(credential.expiresAt)),
    ]),
  ];
  return "\uFEFF" + rows.map((row) => row.map(csvCell).join(";")).join("\r\n");
}

function CredentialPanel({
  state,
  origin,
}: Readonly<{ state: AccountActionState; origin: string }>) {
  const [copied, setCopied] = useState<string | null>(null);

  if (state.status === "idle") return null;

  const messageFor = (credential: IssuedCredential) =>
    [
      `Hei ${credential.displayName},`,
      "",
      "du har fått tilgang til Trenerutdanning.",
      "Åpne lenken under og lag ditt eget passord:",
      linkFor(origin, credential),
      "",
      `Brukernavnet ditt er ${credential.email}.`,
      `Lenken virker én gang, fram til ${dateFormatter.format(new Date(credential.expiresAt))}.`,
      `Senere logger du inn på ${origin}/logg-inn.`,
    ].join("\n");

  const download = () => {
    const blob = new Blob([credentialsCsv(origin, state.credentials)], {
      type: "text/csv;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "innlogging-trenerutdanning.csv";
    link.click();
    // Noen nettlesere avbryter nedlastingen hvis adressen fjernes med en gang.
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
  };

  const copy = async (credential: IssuedCredential) => {
    await navigator.clipboard.writeText(messageFor(credential));
    setCopied(credential.profileId);
  };

  return (
    <section
      aria-live="polite"
      className={styles.result}
      data-ok={state.status === "ok" || undefined}
    >
      <p className={styles.resultMessage} role="status">
        <span aria-hidden="true">{state.status === "ok" ? "✓" : "⚠"}</span>{" "}
        {state.message}
      </p>

      {state.credentials.length > 0 ? (
        <>
          <p className={styles.resultWarning}>
            Lenkene vises bare nå, og hver lenke virker én gang.
          </p>
          <div className={styles.tableWrap}>
            <table className={styles.table}>
              <thead>
                <tr>
                  <th scope="col">Navn</th>
                  <th scope="col">Brukernavn</th>
                  <th scope="col">Personlig lenke</th>
                  <th scope="col">
                    <span className={styles.srOnly}>Handling</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {state.credentials.map((credential) => (
                  <tr key={credential.profileId}>
                    <th scope="row">{credential.displayName}</th>
                    <td>{credential.email}</td>
                    <td>
                      <input
                        aria-label={`Personlig lenke til ${credential.displayName}`}
                        className={styles.linkField}
                        onFocus={(event) => event.currentTarget.select()}
                        readOnly
                        value={linkFor(origin, credential)}
                      />
                      <small>
                        Virker til{" "}
                        {dateFormatter.format(new Date(credential.expiresAt))}
                        {credential.emailed ? ". Sendt på e-post." : ""}
                      </small>
                    </td>
                    <td className={styles.rowActions}>
                      <Button onClick={() => void copy(credential)}>
                        {copied === credential.profileId ? "Kopiert" : "Kopier"}
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className={styles.resultActions}>
            <Button onClick={download} priority="primary">
              Last ned
            </Button>
          </div>
        </>
      ) : null}
    </section>
  );
}

/** «Endre» samler skjemaet og innloggingen til én person. */
function PersonActions({
  children,
  name,
}: Readonly<{ children: ReactNode; name: string }>) {
  return (
    <details className={styles.more}>
      <summary>
        Endre<span className="nivaa-sr-only"> {name}</span>
      </summary>
      <div>{children}</div>
    </details>
  );
}

function PersonForm({
  action,
  busy,
  failed,
  person,
}: Readonly<{
  action: (formData: FormData) => void;
  busy: boolean;
  /** Satt når lagringen av denne personen feilet. */
  failed: AccountActionState | null;
  person: PersonRow;
}>) {
  const id = useId();
  const kept = failed?.values;
  return (
    // React tømmer skjemaet etter en handling. Ny nøkkel fyller det inn igjen.
    <form
      action={action}
      className={styles.personForm}
      key={kept ? JSON.stringify(kept) : "person"}
    >
      {failed ? (
        <p className={styles.formError} role="alert">
          {failed.message}
        </p>
      ) : null}
      <input name="profileId" type="hidden" value={person.profileId} />
      <div className={styles.field}>
        <label htmlFor={`${id}-name`}>Navn</label>
        <input
          autoComplete="off"
          defaultValue={kept?.displayName ?? person.displayName}
          id={`${id}-name`}
          maxLength={120}
          minLength={2}
          name="displayName"
          required
        />
      </div>
      <div className={styles.field}>
        <label htmlFor={`${id}-email`}>
          {person.login === "none" ? "E-post" : "E-post (brukernavn)"}
        </label>
        <input
          autoComplete="off"
          defaultValue={kept?.email ?? person.email}
          id={`${id}-email`}
          maxLength={254}
          name="email"
          required
          type="email"
        />
      </div>
      <div className={styles.field}>
        <label htmlFor={`${id}-club`}>Klubb</label>
        <input
          autoComplete="off"
          defaultValue={kept?.clubName ?? person.clubName ?? ""}
          id={`${id}-club`}
          maxLength={120}
          name="clubName"
        />
      </div>
      <div className={styles.field}>
        <label htmlFor={`${id}-level`}>Fullført før portalen</label>
        <select
          defaultValue={
            kept?.levelBeforePortal ?? String(person.levelBeforePortal ?? "")
          }
          id={`${id}-level`}
          name="levelBeforePortal"
        >
          <option value="">Ingen</option>
          <option value="1">Trener 1</option>
          <option value="2">Trener 1 og 2</option>
        </select>
      </div>
      <Button disabled={busy} type="submit">
        Lagre
      </Button>
    </form>
  );
}

export function UserAdministration({
  mailConfigured,
  people,
  courses,
  filter,
  summary,
}: Props) {
  const filtered = Boolean(
    filter.query || filter.courseRunId || filter.role || filter.login,
  );
  const [addState, addAction, adding] = useActionState(addPersonAction, idle);
  const [issueState, issueAction, issuing] = useActionState(
    issueLoginAction,
    idle,
  );
  const [bulkState, bulkAction, bulking] = useActionState(
    issueCourseLoginsAction,
    idle,
  );
  const [activeState, activeAction, toggling] = useActionState(
    setLoginActiveAction,
    idle,
  );
  const [editState, editAction, editing] = useActionState(
    updatePersonAction,
    idle,
  );
  const [role, setRole] = useState("student");
  const formId = useId();
  // React tømmer skjemaet etter en handling. Ved feil fylles det inn igjen
  // med det som ble sendt, og `key` sørger for at feltene tegnes på nytt.
  const [seenAddState, setSeenAddState] = useState(addState);
  if (seenAddState !== addState) {
    setSeenAddState(addState);
    if (addState.values?.role) setRole(addState.values.role);
  }
  const kept = addState.status === "error" ? (addState.values ?? {}) : {};

  const origin = useMemo(
    () => (typeof window === "undefined" ? "" : window.location.origin),
    [],
  );
  const busy = editing || adding || issuing || bulking || toggling;

  return (
    <>
      <details className="nivaa-fold">
        <summary>
          <h2>Legg til person</h2>
        </summary>
        <form
          action={addAction}
          className={styles.form}
          key={
            addState.status === "error"
              ? addState.message + JSON.stringify(kept)
              : "add"
          }
        >
          <div className={styles.field}>
            <label htmlFor={`${formId}-name`}>Navn</label>
            <input
              autoComplete="off"
              id={`${formId}-name`}
              maxLength={120}
              minLength={2}
              defaultValue={kept.displayName}
              name="displayName"
              required
            />
          </div>
          <div className={styles.field}>
            <label htmlFor={`${formId}-email`}>E-post</label>
            <input
              autoComplete="off"
              id={`${formId}-email`}
              maxLength={254}
              defaultValue={kept.email}
              name="email"
              required
              type="email"
            />
          </div>
          <div className={styles.field}>
            <label htmlFor={`${formId}-role`}>Rolle</label>
            <select
              id={`${formId}-role`}
              name="role"
              onChange={(event) => setRole(event.target.value)}
              value={role}
            >
              <option value="student">Deltaker</option>
              <option value="course_teacher">Kurslærer</option>
              <option value="administrator">Utdanningsansvarlig</option>
            </select>
          </div>
          {role === "administrator" ? null : (
            <div className={styles.field}>
              <label htmlFor={`${formId}-course`}>Kurs</label>
              <select
                defaultValue={kept.courseRunId ?? filter.courseRunId}
                id={`${formId}-course`}
                name="courseRunId"
                required={role === "student"}
              >
                <option value="">
                  {role === "student" ? "Velg kurs" : "Ingen"}
                </option>
                {courses.map((course) => (
                  <option key={course.id} value={course.id}>
                    {course.title}
                  </option>
                ))}
              </select>
            </div>
          )}
          <div className={styles.field}>
            <label htmlFor={`${formId}-club`}>Klubb (valgfritt)</label>
            <input
              autoComplete="off"
              id={`${formId}-club`}
              maxLength={120}
              defaultValue={kept.clubName}
              name="clubName"
            />
          </div>
          <div className={styles.field}>
            <label htmlFor={`${formId}-phone`}>Telefon (valgfritt)</label>
            <input
              autoComplete="off"
              id={`${formId}-phone`}
              maxLength={40}
              defaultValue={kept.phone}
              name="phone"
              type="tel"
            />
          </div>
          <label className={`nivaa-check ${styles.check}`}>
            <input
              className="nivaa-checkbox"
              defaultChecked
              name="createLogin"
              type="checkbox"
            />
            Lag innlogging nå
          </label>
          <div className={styles.formActions}>
            <Button disabled={busy} priority="primary" type="submit">
              {adding ? "Lagrer …" : "Legg til"}
            </Button>
          </div>
        </form>
        {role === "administrator" ? (
          <p className={styles.hint}>Ser og endrer alt i portalen.</p>
        ) : null}
        <CredentialPanel origin={origin} state={addState} />
      </details>

      <details className="nivaa-fold">
        <summary>
          <h2>Innlogging for et kurs</h2>
        </summary>
        <p className={styles.hint}>
          Alle på kurset som aldri har logget inn, får en personlig lenke.{" "}
          {mailConfigured
            ? "Lenkene sendes på e-post."
            : "Du sender lenkene selv."}
        </p>
        <form action={bulkAction} className={styles.inlineForm}>
          <div className={styles.field}>
            <label htmlFor={`${formId}-bulk-course`}>Kurs</label>
            <select
              defaultValue={filter.courseRunId}
              id={`${formId}-bulk-course`}
              name="courseRunId"
              required
            >
              <option value="">Velg kurs</option>
              {courses.map((course) => (
                <option key={course.id} value={course.id}>
                  {course.title}
                </option>
              ))}
            </select>
          </div>
          <Button disabled={busy} type="submit">
            {bulking ? "Lager …" : "Lag lenker"}
          </Button>
        </form>
        <CredentialPanel origin={origin} state={bulkState} />
      </details>

      <section aria-labelledby={`${formId}-list`} className={styles.card}>
        <h2 className="nivaa-sr-only" id={`${formId}-list`}>
          Alle personer
        </h2>
        <form
          action="/admin/brukere"
          className={styles.inlineForm}
          method="get"
        >
          <div className={`${styles.field} ${styles.searchField}`}>
            <label htmlFor={`${formId}-q`}>Søk</label>
            <input
              defaultValue={filter.query}
              id={`${formId}-q`}
              maxLength={80}
              name="q"
              type="search"
            />
          </div>
          <div className={styles.field}>
            <label htmlFor={`${formId}-filter-course`}>Kurs</label>
            <select
              defaultValue={filter.courseRunId}
              id={`${formId}-filter-course`}
              name="kurs"
            >
              <option value="">Alle kurs</option>
              {courses.map((course) => (
                <option key={course.id} value={course.id}>
                  {course.title}
                </option>
              ))}
            </select>
          </div>
          <div className={`${styles.field} ${styles.narrowField}`}>
            <label htmlFor={`${formId}-filter-role`}>Rolle</label>
            <select
              defaultValue={filter.role}
              id={`${formId}-filter-role`}
              name="rolle"
            >
              <option value="">Alle roller</option>
              {Object.entries(PEOPLE_ROLE_LABEL).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </div>
          <div className={`${styles.field} ${styles.narrowField}`}>
            <label htmlFor={`${formId}-filter-login`}>Innlogging</label>
            <select
              defaultValue={filter.login}
              id={`${formId}-filter-login`}
              name="innlogging"
            >
              <option value="">Alle</option>
              {Object.entries(PEOPLE_LOGIN_LABEL).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </div>
          <Button type="submit">Vis</Button>
          {filtered ? (
            <a className={styles.reset} href="/admin/brukere">
              Nullstill
            </a>
          ) : null}
        </form>
        {summary ? (
          <p aria-live="polite" className={styles.summary}>
            {summary}
          </p>
        ) : null}

        {editState.status === "ok" ? (
          <CredentialPanel origin={origin} state={editState} />
        ) : null}
        <CredentialPanel origin={origin} state={issueState} />
        <CredentialPanel origin={origin} state={activeState} />

        {people.length === 0 ? (
          <p className={styles.empty}>
            {filtered
              ? "Ingen personer passer til søket. Prøv et kortere søkeord eller færre filtre."
              : "Ingen personer er lagt til ennå."}
          </p>
        ) : (
          <div className={styles.tableWrap}>
            <table className={`${styles.table} ${styles.people}`}>
              <thead>
                <tr>
                  <th scope="col">Navn</th>
                  <th scope="col">Roller</th>
                  <th scope="col">Innlogging</th>
                  <th scope="col">
                    <span className={styles.srOnly}>Handlinger</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {people.map((person) => (
                  <tr key={person.profileId}>
                    <th scope="row">
                      {person.displayName}
                      <small>
                        {person.email}
                        {person.clubName ? ` · ${person.clubName}` : ""}
                      </small>
                    </th>
                    <td>
                      <ul className={styles.roles}>
                        {person.isAdministrator ? (
                          <li>Utdanningsansvarlig</li>
                        ) : null}
                        {person.teaches.map((course) => (
                          <li key={`t-${course.id}`}>
                            Kurslærer:{" "}
                            <Link href={`/admin/courses/${course.id}`}>
                              {course.title}
                            </Link>
                          </li>
                        ))}
                        {person.attends.map((course) => (
                          <li key={`a-${course.id}`}>
                            Deltaker:{" "}
                            <Link
                              href={`/admin/courses/${course.id}#${course.anchor}`}
                            >
                              {course.title}
                            </Link>
                            {course.missingLevel ? (
                              <small>
                                <span aria-hidden="true">⚠ </span>
                                {missingDiplomaText(course.missingLevel)}
                              </small>
                            ) : null}
                          </li>
                        ))}
                        {!person.isAdministrator &&
                        person.teaches.length === 0 &&
                        person.attends.length === 0 ? (
                          <li className={styles.muted}>Ingen roller</li>
                        ) : null}
                      </ul>
                    </td>
                    <td>
                      {person.login === "active" ? (
                        <span className="nivaa-sr-only">
                          {loginLabel.active}
                        </span>
                      ) : (
                        <span
                          className={styles.login}
                          data-login={person.login}
                        >
                          {loginLabel[person.login]}
                        </span>
                      )}
                    </td>
                    <td className={styles.rowActions}>
                      {person.login === "none" ? (
                        <form action={issueAction}>
                          <input
                            name="profileId"
                            type="hidden"
                            value={person.profileId}
                          />
                          <Button disabled={busy} type="submit">
                            Lag innlogging
                          </Button>
                        </form>
                      ) : null}
                      <PersonActions
                        // Ny nøkkel lukker feltet når endringen er lagret.
                        key={`${person.displayName}|${person.email}|${person.clubName}|${person.levelBeforePortal}`}
                        name={person.displayName}
                      >
                        <PersonForm
                          action={editAction}
                          busy={busy}
                          failed={
                            editState.status === "error" &&
                            editState.values?.profileId === person.profileId
                              ? editState
                              : null
                          }
                          person={person}
                        />
                        {person.login === "none" ? null : (
                          <div className={styles.loginActions}>
                            <form
                              action={issueAction}
                              onSubmit={(event) => {
                                if (
                                  !window.confirm(
                                    `Lage ny lenke til ${person.displayName}? Passordet og eldre lenker slutter å virke.`,
                                  )
                                ) {
                                  event.preventDefault();
                                }
                              }}
                            >
                              <input
                                name="profileId"
                                type="hidden"
                                value={person.profileId}
                              />
                              <Button disabled={busy} type="submit">
                                Ny lenke
                              </Button>
                            </form>
                            <form action={activeAction}>
                              <input
                                name="profileId"
                                type="hidden"
                                value={person.profileId}
                              />
                              <input
                                name="active"
                                type="hidden"
                                value={
                                  person.login === "blocked" ? "true" : "false"
                                }
                              />
                              <Button
                                disabled={busy}
                                priority="quiet"
                                type="submit"
                              >
                                {person.login === "blocked"
                                  ? "Åpne igjen"
                                  : "Sperr"}
                              </Button>
                            </form>
                          </div>
                        )}
                      </PersonActions>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}
