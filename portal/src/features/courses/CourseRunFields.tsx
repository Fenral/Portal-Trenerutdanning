"use client";

import Link from "next/link";

import { Button } from "@/components/ui/Button";

import {
  courseYearLabel,
  defaultSessions,
  draftLocationName,
  emptySession,
  hoursValue,
  instructorsAt,
  MAX_SESSION_HOURS,
  MAX_SESSIONS,
  suggestedTitle,
  withContact,
  withDefaultLocation,
  yearOf,
  type CourseDraft,
  type CourseLevel,
  type FieldInstructor,
  type SessionDraft,
} from "./season";

import styles from "./CourseRunFields.module.css";

export type FieldLocation = Readonly<{
  name: string;
  address: string | null;
}>;

const OTHER_LOCATION = "__annet";

function titleFor(draft: CourseDraft): string {
  return suggestedTitle(
    draft.templateCode,
    draftLocationName(draft),
    yearOf(draft.startsOn),
  );
}

function sameSessions(a: readonly SessionDraft[], b: readonly SessionDraft[]) {
  return JSON.stringify(a) === JSON.stringify(b);
}

/**
 * Feltene for et nytt kurs, delt av «Ny kursgjennomføring» og importen.
 * Kontrollert av forelderen, så verdiene overlever en feilmelding fra
 * serveren. Navnet foreslås fra trinn, sted og år til admin skriver eget.
 */
export function CourseRunFields({
  value,
  onChange,
  instructors,
  locations,
  currentYear,
  idPrefix = "course",
}: Readonly<{
  value: CourseDraft;
  onChange: (next: CourseDraft) => void;
  instructors: readonly FieldInstructor[];
  locations: readonly FieldLocation[];
  currentYear: number;
  idPrefix?: string;
}>) {
  const id = (name: string) => `${idPrefix}-${name}`;
  const otherLocation = value.locationKey === "" && value.locationName !== "";
  const locationSelectValue = value.locationKey
    ? value.locationKey
    : otherLocation
      ? OTHER_LOCATION
      : "";
  const startYear = yearOf(value.startsOn);
  const available = instructorsAt(instructors, value.templateCode);

  /** Oppdaterer utkastet og holder foreslått navn og samlingssted i takt. */
  function update(patch: Partial<CourseDraft>) {
    const next = { ...value, ...patch };
    if (value.title === "" || value.title === titleFor(value)) {
      next.title = titleFor(next);
    }
    const previousLocation = draftLocationName(value);
    const nextLocation = draftLocationName(next);
    if (previousLocation !== nextLocation && !patch.sessions) {
      next.sessions = withDefaultLocation(
        next.sessions,
        previousLocation,
        nextLocation,
      );
    }
    onChange(next);
  }

  function changeLevel(level: CourseLevel) {
    // Har admin ikke rørt samlingene, følger standardplanen trinnet.
    const untouched = sameSessions(
      value.sessions,
      withDefaultLocation(
        defaultSessions(value.templateCode),
        "",
        draftLocationName(value),
      ),
    );
    const allowed = new Set(
      instructorsAt(instructors, level).map((instructor) => instructor.id),
    );
    update({
      templateCode: level,
      teacherIds: value.teacherIds.filter((teacher) => allowed.has(teacher)),
      ...(untouched
        ? {
            sessions: withDefaultLocation(
              defaultSessions(level),
              "",
              draftLocationName(value),
            ),
          }
        : {}),
    });
  }

  function changeSession(index: number, patch: Partial<SessionDraft>) {
    const sessions = value.sessions.map((session, position) => {
      if (position !== index) return session;
      const next = { ...session, ...patch };
      // Endagssamling er vanligst: til-dato følger fra-dato til den settes.
      if (
        patch.startsOn !== undefined &&
        (session.endsOn === "" || session.endsOn === session.startsOn)
      ) {
        next.endsOn = patch.startsOn;
      }
      return next;
    });
    onChange({ ...value, sessions });
  }

  function addSession() {
    if (value.sessions.length >= MAX_SESSIONS) return;
    const regular = value.sessions.filter((s) => s.type === "regular").length;
    onChange({
      ...value,
      sessions: [
        ...value.sessions,
        { ...emptySession(regular + 1), location: draftLocationName(value) },
      ],
    });
  }

  function removeSession(index: number) {
    onChange({
      ...value,
      sessions: value.sessions.filter((_, position) => position !== index),
    });
  }

  return (
    <div className={styles.fields}>
      <fieldset className={styles.group}>
        <legend>Kurset</legend>
        <div className={styles.grid}>
          <label htmlFor={id("level")}>
            Trinn
            <select
              id={id("level")}
              onChange={(event) =>
                changeLevel(event.target.value as CourseLevel)
              }
              required
              value={value.templateCode}
            >
              <option value="T1">Trener 1</option>
              <option value="T2">Trener 2</option>
              <option value="T3">Trener 3</option>
            </select>
          </label>

          <label htmlFor={id("location")}>
            Kurssted
            <select
              id={id("location")}
              onChange={(event) => {
                const picked = event.target.value;
                if (picked === OTHER_LOCATION) {
                  update({ locationKey: "", locationName: " " });
                } else {
                  update({ locationKey: picked, locationName: "" });
                }
              }}
              required={value.templateCode === "T1"}
              value={locationSelectValue}
            >
              <option value="">
                {value.templateCode === "T1" ? "Velg kurssted" : "Ikke valgt"}
              </option>
              {locations.map((location) => (
                <option key={location.name} value={location.name}>
                  {location.name}
                  {location.address ? ` · ${location.address}` : ""}
                </option>
              ))}
              <option value={OTHER_LOCATION}>Annet sted …</option>
            </select>
          </label>

          {otherLocation ? (
            <div className={styles.wide}>
              <label htmlFor={id("location-name")}>
                Navn på nytt kurssted
                <input
                  aria-describedby={id("location-hint")}
                  autoFocus
                  id={id("location-name")}
                  onChange={(event) =>
                    update({ locationName: event.target.value || " " })
                  }
                  placeholder="F.eks. Oslo GK"
                  required={value.templateCode === "T1"}
                  value={
                    value.locationName.trim() === "" ? "" : value.locationName
                  }
                />
              </label>
              <small className={styles.hint} id={id("location-hint")}>
                Adressen legger du inn under{" "}
                <Link href="/admin/kurssteder" target="_blank">
                  Kurssteder
                </Link>
                .
              </small>
            </div>
          ) : null}

          <label htmlFor={id("starts-on")}>
            Kurset starter
            <input
              id={id("starts-on")}
              onChange={(event) => {
                const startsOn = event.target.value;
                update({
                  startsOn,
                  endsOn:
                    value.endsOn === "" || value.endsOn < startsOn
                      ? startsOn
                      : value.endsOn,
                });
              }}
              required
              type="date"
              value={value.startsOn}
            />
          </label>

          <label htmlFor={id("ends-on")}>
            Kurset avsluttes
            <input
              id={id("ends-on")}
              min={value.startsOn || undefined}
              onChange={(event) => update({ endsOn: event.target.value })}
              type="date"
              value={value.endsOn}
            />
          </label>

          <p className={styles.yearLine} aria-live="polite">
            {startYear ? (
              <>
                Kursår{" "}
                <strong>
                  {courseYearLabel(value.templateCode, startYear)}
                </strong>
                {startYear > currentYear
                  ? " · neste sesong"
                  : startYear === currentYear
                    ? " · inneværende år"
                    : " · tidligere år"}
              </>
            ) : null}
          </p>

          <label className={styles.wide} htmlFor={id("title")}>
            Navn på kurset
            <input
              id={id("title")}
              onChange={(event) =>
                onChange({ ...value, title: event.target.value })
              }
              placeholder="Trener 1 · Oslo GK"
              required
              value={value.title}
            />
          </label>

          <label className={styles.checkbox}>
            <input
              checked={value.copyLearningPath}
              onChange={(event) =>
                onChange({ ...value, copyLearningPath: event.target.checked })
              }
              type="checkbox"
            />
            Kopier læringsløp fra forrige kurs
          </label>
        </div>
      </fieldset>

      <fieldset className={styles.group}>
        <legend>Kurslærere</legend>
        {available.length === 0 ? (
          <p className={styles.hint}>
            Ingen står på lista for Trener {value.templateCode.slice(1)}.{" "}
            <Link href="/admin/access#kurslaererliste" target="_blank">
              Legg til
            </Link>
          </p>
        ) : (
          <ul className={styles.teachers}>
            {available.map((instructor) => (
              <li key={instructor.id}>
                <label className={styles.checkbox}>
                  <input
                    checked={value.teacherIds.includes(instructor.id)}
                    onChange={(event) =>
                      onChange({
                        ...value,
                        teacherIds: event.target.checked
                          ? [...value.teacherIds, instructor.id]
                          : value.teacherIds.filter(
                              (teacher) => teacher !== instructor.id,
                            ),
                      })
                    }
                    type="checkbox"
                  />
                  <span>
                    {instructor.name}
                    {instructor.club ? (
                      <small> · {instructor.club}</small>
                    ) : null}
                  </span>
                </label>
              </li>
            ))}
          </ul>
        )}
      </fieldset>

      <fieldset className={styles.group}>
        <legend>
          Samlinger{" "}
          <span className={styles.count}>({value.sessions.length})</span>
        </legend>
        <p className={styles.hint}>Samlinger uten dato lagres ikke.</p>
        <ol className={styles.sessions}>
          {value.sessions.map((session, index) => {
            const label = session.title.trim() || `Samling ${index + 1}`;
            const rowId = (name: string) => id(`session-${index}-${name}`);
            return (
              <li className={styles.session} key={index}>
                <div className={styles.sessionHead}>
                  <label htmlFor={rowId("title")}>
                    <span className="nivaa-sr-only">
                      Tittel på samling {index + 1}
                    </span>
                    <input
                      className={styles.sessionTitle}
                      id={rowId("title")}
                      onChange={(event) =>
                        changeSession(index, { title: event.target.value })
                      }
                      value={session.title}
                    />
                  </label>
                  <Button
                    className={styles.remove}
                    disabled={value.sessions.length <= 1}
                    onClick={() => removeSession(index)}
                    priority="quiet"
                  >
                    Fjern<span className="nivaa-sr-only"> {label}</span>
                  </Button>
                </div>
                <div className={styles.sessionGrid}>
                  <label htmlFor={rowId("starts-on")}>
                    Fra
                    <input
                      id={rowId("starts-on")}
                      onChange={(event) =>
                        changeSession(index, { startsOn: event.target.value })
                      }
                      type="date"
                      value={session.startsOn}
                    />
                  </label>
                  <label htmlFor={rowId("starts-at")}>
                    kl.
                    <input
                      id={rowId("starts-at")}
                      onChange={(event) =>
                        changeSession(index, { startsAt: event.target.value })
                      }
                      type="time"
                      value={session.startsAt}
                    />
                  </label>
                  <label htmlFor={rowId("ends-on")}>
                    Til
                    <input
                      id={rowId("ends-on")}
                      min={session.startsOn || undefined}
                      onChange={(event) =>
                        changeSession(index, { endsOn: event.target.value })
                      }
                      type="date"
                      value={session.endsOn}
                    />
                  </label>
                  <label htmlFor={rowId("ends-at")}>
                    kl.
                    <input
                      id={rowId("ends-at")}
                      onChange={(event) =>
                        changeSession(index, { endsAt: event.target.value })
                      }
                      type="time"
                      value={session.endsAt}
                    />
                  </label>
                  <label htmlFor={rowId("location")}>
                    Sted
                    <input
                      id={rowId("location")}
                      onChange={(event) =>
                        changeSession(index, { location: event.target.value })
                      }
                      placeholder="Klubb eller arena"
                      value={session.location}
                    />
                  </label>
                  <label htmlFor={rowId("contact")}>
                    Kontakt i klubben
                    <input
                      id={rowId("contact")}
                      maxLength={200}
                      onChange={(event) =>
                        onChange({
                          ...value,
                          sessions: withContact(
                            value.sessions,
                            index,
                            event.target.value,
                          ),
                        })
                      }
                      placeholder="Navn og telefon"
                      value={session.contact}
                    />
                  </label>
                  <label htmlFor={rowId("type")}>
                    Type
                    <select
                      id={rowId("type")}
                      onChange={(event) => {
                        const type =
                          event.target.value === "youth_drive"
                            ? "youth_drive"
                            : "regular";
                        changeSession(index, {
                          type,
                          required: type === "regular",
                        });
                      }}
                      value={session.type}
                    >
                      <option value="regular">Samling eller webinar</option>
                      <option value="youth_drive">Ungdomsdriven</option>
                    </select>
                  </label>
                  {session.type === "regular" ? (
                    <label htmlFor={rowId("hours")}>
                      Timer oppmøte
                      <input
                        id={rowId("hours")}
                        max={MAX_SESSION_HOURS}
                        min={1}
                        onChange={(event) =>
                          changeSession(index, { hours: event.target.value })
                        }
                        type="number"
                        value={hoursValue(session)}
                      />
                    </label>
                  ) : null}
                  <label className={styles.checkbox}>
                    <input
                      checked={session.required}
                      onChange={(event) =>
                        changeSession(index, { required: event.target.checked })
                      }
                      type="checkbox"
                    />
                    Obligatorisk
                  </label>
                </div>
              </li>
            );
          })}
        </ol>
        <Button
          disabled={value.sessions.length >= MAX_SESSIONS}
          onClick={addSession}
          priority="secondary"
        >
          Ny samling
        </Button>
      </fieldset>
    </div>
  );
}
