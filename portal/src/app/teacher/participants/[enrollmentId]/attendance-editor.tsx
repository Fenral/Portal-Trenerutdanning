"use client";

import { Fragment, useEffect, useMemo, useState, type ReactNode } from "react";
import { useFormStatus } from "react-dom";

import {
  initialAttendanceDraft,
  isAttendanceDraftDirty,
  type AttendanceDraft,
} from "@/features/attendance/batch";
import { wholeHours } from "@/features/attendance/hours";
import { matrixCell } from "@/features/attendance/matrix";
import {
  attendanceDisplayPercentage,
  meetsAttendanceRequirement,
  ATTENDANCE_REQUIREMENT_RATIO,
} from "@/features/attendance/percentage";

import { AttendanceChoice } from "../../attendance/attendance-choice";
import { recordAttendanceBatchAction } from "../actions";
import styles from "../participants.module.css";
import { groupModulesByRequirement } from "./requirement-groups";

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
}>;

const dateFormatter = new Intl.DateTimeFormat("nb-NO", {
  dateStyle: "medium",
  timeZone: "Europe/Oslo",
});

function remainingAbsenceText(hours: number): string {
  return `${hours} ${hours === 1 ? "time" : "timer"} fravær igjen`;
}

function GroupHead({
  title,
  done,
  total,
  summary,
  tone,
}: Readonly<{
  title: string;
  done: number;
  total: number;
  /** Erstatter «x av y fullført» der kravet ikke telles i aktiviteter. */
  summary?: string;
  tone?: "success" | "danger";
}>) {
  const percentage = total === 0 ? 0 : Math.round((done / total) * 100);
  const text = summary ?? `${done} av ${total} fullført`;
  return (
    <div className={styles.requirementGroupHead} data-tone={tone}>
      <h3>{title}</h3>
      <span
        aria-label={`${title}: ${text}`}
        className={styles.requirementBar}
        role="img"
      >
        <span style={{ width: `${percentage}%` }} />
      </span>
      <span className={styles.requirementCount}>{text}</span>
    </div>
  );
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
};

export function ParticipantAttendanceView({
  enrollmentId,
  participant,
  notice,
  actions,
  returnPath,
}: ParticipantAttendanceViewProps) {
  const [drafts, setDrafts] = useState<Record<string, AttendanceDraft>>(() =>
    Object.fromEntries(
      participant.sessions.map((session) => [
        session.id,
        initialAttendanceDraft(session),
      ]),
    ),
  );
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

  const groups = useMemo(
    () => groupModulesByRequirement(participant.modules),
    [participant.modules],
  );

  // Oppmøtet løper fra første samling, rett etter oppstarten.
  const attendanceGroup = (
    <li className={styles.requirementGroup}>
      <GroupHead
        done={attendance.percentage}
        summary={`${attendance.percentage} % oppmøte, krav 80 % · ${attendance.recordedSessionCount} av ${attendance.sessionCount} samlinger ført`}
        title="Oppmøte"
        tone={
          attendance.percentage >= ATTENDANCE_REQUIREMENT_RATIO * 100
            ? "success"
            : "danger"
        }
        total={100}
      />
    </li>
  );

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
          <p>Fra oppstart til eksamen. Alle krav vises.</p>
        </div>
        <ol className={styles.requirementTree}>
          {groups[0]?.key === "oppstart" ? null : attendanceGroup}
          {groups.map((group) => (
            <Fragment key={group.key}>
              <li className={styles.requirementGroup}>
                <GroupHead
                  done={group.completedCount}
                  title={group.title}
                  total={group.totalCount}
                />
                <ul className={styles.requirementModules}>
                  {group.modules.map((module) => (
                    <li key={module.id}>
                      <div className={styles.requirementModuleHead}>
                        <strong>{module.title}</strong>
                        <span>
                          {module.completedCount} av {module.totalCount}
                        </span>
                      </div>
                      <ul className={styles.requirementItems}>
                        {module.activities.map((activity) => (
                          <li
                            data-state={
                              activity.completed
                                ? "done"
                                : activity.required
                                  ? "open"
                                  : "optional"
                            }
                            key={activity.id}
                          >
                            <span>{activity.title}</span>
                            <small>
                              {activity.completed
                                ? "Fullført"
                                : activity.required
                                  ? "Gjenstår"
                                  : "Valgfri"}
                            </small>
                          </li>
                        ))}
                      </ul>
                    </li>
                  ))}
                </ul>
              </li>
              {group.key === "oppstart" ? attendanceGroup : null}
            </Fragment>
          ))}
        </ol>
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
                          : "Ikke registrert"}
                    </span>
                    <div className={styles.sessionChoice}>
                      <AttendanceChoice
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
