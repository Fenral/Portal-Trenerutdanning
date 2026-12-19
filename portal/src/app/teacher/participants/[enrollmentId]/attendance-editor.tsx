"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";
import { useFormStatus } from "react-dom";

import {
  initialAttendanceDraft,
  isAttendanceDraftDirty,
  notStartedReason,
  type AttendanceDraft,
} from "@/features/attendance/batch";
import { wholeHours } from "@/features/attendance/hours";
import { matrixCell } from "@/features/attendance/matrix";
import {
  attendanceDisplayPercentage,
  meetsAttendanceRequirement,
  ATTENDANCE_REQUIREMENT_RATIO,
} from "@/features/attendance/percentage";
import { Progress } from "@/components/ui/Progress";

import { AttendanceChoice } from "../../attendance/attendance-choice";
import { recordAttendanceBatchAction } from "../actions";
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
  /** Hvor lagringen sender læreren tilbake (profilen, med ?kurs=). */
  returnPath?: string;
  /** Tidspunktet «ikke startet» måles mot; settes i tester. */
  now?: Date;
}>;

const dateFormatter = new Intl.DateTimeFormat("nb-NO", {
  dateStyle: "medium",
  timeZone: "Europe/Oslo",
});

function remainingAbsenceText(hours: number): string {
  return `${hours} ${hours === 1 ? "time" : "timer"} fravær igjen`;
}

function SaveButton({ changes }: Readonly<{ changes: number }>) {
  const { pending } = useFormStatus();
  return (
    <button
      className="nivaa-button nivaa-button--primary"
      disabled={changes === 0 || pending}
      type="submit"
    >
      {pending ? "Lagrer …" : "Lagre oppmøte"}
    </button>
  );
}

const NOTICE_TEXT: Readonly<Record<string, string>> = {
  "attendance-saved": "Oppmøtet er lagret.",
  "attendance-partial":
    "Noe av oppmøtet ble ikke lagret. Kontroller samlingene og lagre på nytt.",
  "attendance-not-started":
    "Oppmøte kan først føres når samlingen har startet.",
};

export function ParticipantAttendanceView({
  enrollmentId,
  participant,
  notice,
  actions,
  returnPath,
  now,
}: ParticipantAttendanceViewProps) {
  const [drafts, setDrafts] = useState<Record<string, AttendanceDraft>>(() =>
    Object.fromEntries(
      participant.sessions.map((session) => [
        session.id,
        initialAttendanceDraft(session),
      ]),
    ),
  );
  const [renderedAt] = useState(() => now ?? new Date());
  const changes = Object.values(drafts).filter(isAttendanceDraftDirty).length;

  // Ulagrede endringer skal ikke forsvinne ved et feiltrykk.
  useEffect(() => {
    if (changes === 0) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [changes]);

  const attendance = useMemo(() => {
    let recordedMinutes = 0;
    let presentMinutes = 0;
    let totalCourseMinutes = 0;
    let absenceMinutes = 0;
    let recordedSessionCount = 0;

    for (const session of participant.sessions) {
      const draft = drafts[session.id];
      totalCourseMinutes += session.plannedMinutes;

      const sessionAbsenceMinutes = draft?.hoursTouched
        ? (draft.status === "absent" ? draft.absenceHours : 0) * 60
        : session.plannedMinutes - session.presentMinutes;

      if (draft && draft.status !== "unset") {
        recordedSessionCount += 1;
        recordedMinutes += session.plannedMinutes;
        presentMinutes += session.plannedMinutes - sessionAbsenceMinutes;
      }
      if (session.recorded || draft?.hoursTouched) {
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

  function update(sessionId: string, draft: AttendanceDraft) {
    setDrafts((current) => ({ ...current, [sessionId]: draft }));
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
          {NOTICE_TEXT[notice] ??
            "Oppmøtet kunne ikke lagres. Kontroller fraværstimene."}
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
        <form action={recordAttendanceBatchAction}>
          <input
            name="returnPath"
            type="hidden"
            value={returnPath ?? `/teacher/participants/${enrollmentId}`}
          />
          <ol>
            {participant.sessions.map((session) => {
              const draft = drafts[session.id];
              const plannedHours = wholeHours(session.plannedMinutes);
              const lockedReason = notStartedReason(
                session.startsAt,
                renderedAt,
              );
              const dirty = isAttendanceDraftDirty(draft);
              const cell = session.recorded
                ? matrixCell({
                    plannedMinutes: session.plannedMinutes,
                    presentMinutes: session.presentMinutes,
                  })
                : null;

              return (
                <li key={session.id}>
                  <article
                    aria-label={session.title}
                    className={styles.sessionRow}
                  >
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
                    <span
                      className={styles.sessionStatus}
                      data-recorded={(session.recorded && !dirty) || undefined}
                    >
                      {dirty
                        ? "Ikke lagret"
                        : session.recorded
                          ? "Registrert"
                          : lockedReason
                            ? "Ikke startet"
                            : "Ikke registrert"}
                    </span>
                    <div className={styles.sessionChoice}>
                      <AttendanceChoice
                        disabledReason={
                          lockedReason
                            ? "Kan føres når samlingen starter."
                            : null
                        }
                        draft={draft}
                        label={session.title}
                        onChange={(next) => update(session.id, next)}
                        row={{
                          rowKey: session.id,
                          enrollmentId,
                          sessionId: session.id,
                          plannedMinutes: session.plannedMinutes,
                          presentMinutes: session.presentMinutes,
                          recorded: session.recorded,
                          absenceNote: session.absenceNote,
                          startsAt: session.startsAt,
                        }}
                      />
                    </div>
                    {cell && cell.state !== "present" && !dirty ? (
                      <p className={styles.absenceSummary}>
                        {cell.symbol} {cell.label}
                        {session.absenceNote
                          ? ` · Når: ${session.absenceNote}`
                          : ""}
                      </p>
                    ) : null}
                  </article>
                </li>
              );
            })}
          </ol>
          <div className={styles.sessionSaveBar}>
            <p aria-live="polite">
              {changes === 0
                ? "Ingen endringer å lagre"
                : `${changes} ${changes === 1 ? "samling" : "samlinger"} ikke lagret`}
            </p>
            <SaveButton changes={changes} />
          </div>
        </form>
      </section>
    </>
  );
}
