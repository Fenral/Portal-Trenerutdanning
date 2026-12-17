"use client";

import { useMemo, useState, type ReactNode } from "react";

import {
  absenceHoursFromMinutes,
  numericHours,
  wholeHours,
} from "@/features/attendance/hours";
import { matrixCell } from "@/features/attendance/matrix";
import {
  attendanceDisplayPercentage,
  meetsAttendanceRequirement,
  ATTENDANCE_REQUIREMENT_RATIO,
} from "@/features/attendance/percentage";
import { Progress } from "@/components/ui/Progress";

import { AbsenceNoteField } from "../absence-note-field";
import { recordAttendanceAction } from "../actions";
import styles from "../participants.module.css";

type AttendanceSession = Readonly<{
  id: string;
  title: string;
  startsAt: string;
  plannedMinutes: number;
  presentMinutes: number;
  recorded: boolean;
  absenceNote: string | null;
}>;

type AttendanceDraft = Readonly<{
  absenceSelected: boolean;
  absenceHours: string;
  included: boolean;
  touched: boolean;
}>;

type ParticipantAttendanceViewProps = Readonly<{
  enrollmentId: string;
  participant: Readonly<{
    courseTitle: string;
    studentName: string;
    clubName: string;
    progressPercentage: number;
    sessions: readonly AttendanceSession[];
    modules: readonly Readonly<{
      id: string;
      title: string;
      completedCount: number;
      totalCount: number;
      percentage: number;
      activities: readonly Readonly<{
        id: string;
        title: string;
        completed: boolean;
        required: boolean;
      }>[];
    }>[];
  }>;
  notice?: string;
  actions?: ReactNode;
}>;

const dateFormatter = new Intl.DateTimeFormat("nb-NO", {
  dateStyle: "medium",
  timeZone: "Europe/Oslo",
});

function remainingAbsenceText(hours: number): string {
  return `${hours} ${hours === 1 ? "time" : "timer"} fravær igjen`;
}

export function ParticipantAttendanceView({
  enrollmentId,
  participant,
  notice,
  actions,
}: ParticipantAttendanceViewProps) {
  const [drafts, setDrafts] = useState<Record<string, AttendanceDraft>>(() =>
    Object.fromEntries(
      participant.sessions.map((session) => {
        const initialAbsence = absenceHoursFromMinutes(
          session.plannedMinutes,
          session.presentMinutes,
        );
        return [
          session.id,
          {
            absenceSelected: session.recorded && initialAbsence > 0,
            absenceHours: String(initialAbsence),
            included: session.recorded,
            touched: false,
          },
        ];
      }),
    ),
  );

  const attendance = useMemo(() => {
    let recordedMinutes = 0;
    let presentMinutes = 0;
    let totalCourseMinutes = 0;
    let absenceMinutes = 0;
    let recordedSessionCount = 0;

    for (const session of participant.sessions) {
      const draft = drafts[session.id];
      totalCourseMinutes += session.plannedMinutes;

      const sessionAbsenceMinutes = draft?.touched
        ? numericHours(
            draft.absenceSelected ? draft.absenceHours : "0",
            wholeHours(session.plannedMinutes),
          ) * 60
        : session.plannedMinutes - session.presentMinutes;

      if (draft?.included) {
        recordedSessionCount += 1;
        recordedMinutes += session.plannedMinutes;
        presentMinutes += session.plannedMinutes - sessionAbsenceMinutes;
      }
      if (session.recorded || draft?.touched) {
        absenceMinutes += sessionAbsenceMinutes;
      }
    }

    // Delt port og delt visningsregel: læreren skal ikke kunne lese «80 % —
    // krav oppfylt» på grensetilfellet studenten og DB-porten avviser.
    const rawRatio =
      recordedMinutes === 0 ? 0 : presentMinutes / recordedMinutes;
    const allowedAbsenceMinutes =
      totalCourseMinutes * (1 - ATTENDANCE_REQUIREMENT_RATIO);
    const remainingHours = Math.max(
      0,
      Math.floor((allowedAbsenceMinutes - absenceMinutes + 0.001) / 60),
    );

    return {
      percentage: attendanceDisplayPercentage(rawRatio),
      remainingHours,
      recordedSessionCount,
      sessionCount: participant.sessions.length,
      meetsRequirement: meetsAttendanceRequirement({
        rawRatio,
        recordedSessionCount,
        requiredSessionCount: participant.sessions.length,
      }),
    };
  }, [drafts, participant.sessions]);

  function selectAbsence(sessionId: string, selected: boolean) {
    setDrafts((current) => ({
      ...current,
      [sessionId]: {
        ...current[sessionId],
        absenceSelected: selected,
        absenceHours: selected ? current[sessionId].absenceHours : "0",
        included: true,
        touched: true,
      },
    }));
  }

  function changeAbsenceHours(sessionId: string, value: string) {
    setDrafts((current) => ({
      ...current,
      [sessionId]: {
        ...current[sessionId],
        absenceHours: value,
        included: true,
        touched: true,
      },
    }));
  }

  return (
    <>
      <header className={styles.profileHero}>
        <div>
          <p className={styles.eyebrow}>{participant.courseTitle}</p>
          <h1>{participant.studentName}</h1>
          <p>{participant.clubName}</p>
        </div>
        <div className={styles.profileMetrics}>
          <span>
            <small>Progresjon</small>
            <strong>{participant.progressPercentage} %</strong>
          </span>
          <span data-tone={attendance.meetsRequirement ? "success" : "danger"}>
            <small>Oppmøte</small>
            <strong aria-live="polite">
              {attendance.percentage} % oppmøte –{" "}
              {attendance.meetsRequirement
                ? "krav oppfylt"
                : attendance.recordedSessionCount < attendance.sessionCount
                  ? `${attendance.recordedSessionCount} av ${attendance.sessionCount} samlinger ført`
                  : "under kravet"}
            </strong>
          </span>
          <span>
            <small>Krav</small>
            <strong>Oppmøtekrav 80 %</strong>
          </span>
          <span>
            <small>Fraværsramme</small>
            <strong aria-live="polite">
              {remainingAbsenceText(attendance.remainingHours)}
            </strong>
          </span>
        </div>
        {actions}
      </header>

      {notice ? (
        <p
          className={styles.notice}
          role={notice === "attendance-saved" ? "status" : "alert"}
        >
          {notice === "attendance-saved"
            ? "Oppmøtet er lagret."
            : "Oppmøtet kunne ikke lagres. Kontroller fraværstimene."}
        </p>
      ) : null}

      <section className={styles.moduleSection}>
        <div className={styles.sectionIntro}>
          <div>
            <p className={styles.eyebrow}>Detaljert læringsstatus</p>
            <h2>Modulprogresjon</h2>
          </div>
          <p>
            Klikk på en modul for å se hva som er gjort og hva som gjenstår.
          </p>
        </div>
        <div className={styles.moduleGrid}>
          {participant.modules.map((module) => (
            <details className={styles.moduleCard} key={module.id}>
              <summary>
                <strong>{module.title}</strong>
                {/* Den delte komponenten eier klamring, aria og markup — en
                    kopi her ville før eller siden drevet fra sporet den
                    etterligner. */}
                <Progress
                  ariaLabel={`${module.title}: ${module.completedCount} av ${module.totalCount} gjennomført`}
                  label={`${module.completedCount} av ${module.totalCount} gjennomført`}
                  value={module.percentage}
                />
              </summary>
              <ul className={styles.activityList}>
                {module.activities.map((activity) => (
                  <li key={activity.id}>
                    <span>{activity.title}</span>
                    <strong data-completed={activity.completed || undefined}>
                      {activity.completed
                        ? "Fullført"
                        : activity.required
                          ? "Gjenstår"
                          : "Valgfri"}
                    </strong>
                  </li>
                ))}
              </ul>
            </details>
          ))}
        </div>
      </section>

      <section className={styles.sessionSection}>
        <div>
          <p className={styles.eyebrow}>Føres etter hver samling</p>
          <h2>Oppmøte per samling</h2>
        </div>
        <ol>
          {participant.sessions.map((session) => {
            const draft = drafts[session.id];
            const plannedHours = wholeHours(session.plannedMinutes);
            const cell = session.recorded
              ? matrixCell({
                  plannedMinutes: session.plannedMinutes,
                  presentMinutes: session.presentMinutes,
                })
              : null;

            return (
              <li key={session.id}>
                <article>
                  <form
                    action={recordAttendanceAction}
                    className={styles.sessionRow}
                  >
                    <input
                      name="enrollmentId"
                      type="hidden"
                      value={enrollmentId}
                    />
                    <input name="sessionId" type="hidden" value={session.id} />
                    <input
                      name="plannedMinutes"
                      type="hidden"
                      value={session.plannedMinutes}
                    />
                    {session.recorded && !draft.touched ? (
                      // Timene er urørt (f.eks. lagring av kun notat):
                      // behold eksakte minutter i stedet for avrundede timer.
                      <input
                        name="presentMinutes"
                        type="hidden"
                        value={session.presentMinutes}
                      />
                    ) : null}
                    <span className={styles.sessionName}>
                      <strong>{session.title}</strong>
                      <time dateTime={session.startsAt}>
                        {dateFormatter.format(new Date(session.startsAt))}
                      </time>
                    </span>
                    <span
                      className={styles.sessionDuration}
                      title={`Varighet: ${plannedHours} hele timer`}
                    >
                      {plannedHours} t
                    </span>
                    <label className={styles.absenceChoice}>
                      <input
                        checked={draft.absenceSelected}
                        onChange={(event) =>
                          selectAbsence(session.id, event.target.checked)
                        }
                        type="checkbox"
                      />
                      <span>Registrer fravær</span>
                    </label>
                    {draft.absenceSelected ? (
                      <label className={styles.absenceHours}>
                        <input
                          aria-label="Timer fravær"
                          inputMode="numeric"
                          max={plannedHours}
                          min="0"
                          name="absenceHours"
                          onChange={(event) =>
                            changeAbsenceHours(session.id, event.target.value)
                          }
                          required
                          step="1"
                          type="number"
                          value={draft.absenceHours}
                        />
                        <span aria-hidden="true">t fravær</span>
                      </label>
                    ) : (
                      <input name="absenceHours" type="hidden" value="0" />
                    )}
                    <span
                      className={styles.sessionStatus}
                      data-recorded={session.recorded || undefined}
                    >
                      {session.recorded ? "Registrert" : "Ikke registrert"}
                    </span>
                    <input
                      name="reason"
                      type="hidden"
                      value="Registrert etter samling"
                    />
                    <button
                      aria-label={`Lagre oppmøte for ${session.title}`}
                      className={`nivaa-button nivaa-button--secondary ${styles.sessionSave}`}
                      type="submit"
                    >
                      Lagre
                    </button>
                    {cell && cell.state !== "present" ? (
                      <p className={styles.absenceSummary}>
                        {cell.symbol} {cell.label}
                        {session.absenceNote
                          ? ` · Når: ${session.absenceNote}`
                          : ""}
                      </p>
                    ) : null}
                    {draft.absenceSelected ? (
                      <AbsenceNoteField
                        note={session.absenceNote ?? ""}
                        schedule={{
                          startsAt: session.startsAt,
                          plannedHours,
                          onHoursChange: (hours) =>
                            changeAbsenceHours(session.id, String(hours)),
                        }}
                      />
                    ) : (
                      <input name="absenceNote" type="hidden" value="" />
                    )}
                  </form>
                </article>
              </li>
            );
          })}
        </ol>
      </section>
    </>
  );
}
