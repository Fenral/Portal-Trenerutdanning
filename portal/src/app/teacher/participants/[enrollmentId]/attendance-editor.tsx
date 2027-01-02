"use client";

import { Notice } from "@/components/ui/Notice";
import Link from "next/link";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { useFormStatus } from "react-dom";

import { withTeacherScope } from "@/features/access/teacher-scope";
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

import { Tick } from "@/features/learning/Tick";
import type { LearningSection } from "@/features/studieplan/participant-learning";
import {
  attendanceAnswer,
  requirementCount as requirementCountText,
  ANSWER_DONE,
  svarProps,
  type AnswerKey,
} from "@/features/studieplan/answers";
import { ATTENDANCE_MINIMUM_TEXT } from "@/features/studieplan/attendance-progress";

import { AttendanceChoice } from "../../attendance/attendance-choice";
import { recordAttendanceBatchAction } from "../actions";
import styles from "../participants.module.css";

type AttendanceSession = Readonly<{
  id: string;
  title: string;
  startsAt: string;
  /** Starten når samlingen har en timeplan å markere fravær i. */
  slotStart: string | null;
  plannedMinutes: number;
  presentMinutes: number;
  recorded: boolean;
  absenceNote: string | null;
  caughtUpAt: string | null;
}>;

type ParticipantAttendanceViewProps = Readonly<{
  enrollmentId: string;
  participant: Readonly<{
    courseTitle: string;
    studentName: string;
    clubName: string;
    sessions: readonly AttendanceSession[];
  }>;
  /** Pensum, praksis og eksamen, likt deltakerens Læringsløp. */
  learning: readonly LearningSection[];
  /** Kurset er fullført (diplom): alle kravene vises som fullført. */
  issued?: boolean;
  notice?: string;
  actions?: ReactNode;
  /** Hvor lagringen sender læreren tilbake (profilen, med ?kurs=). */
  returnPath?: string;
  /** Kurset i lenkene til praksis og eksamen (?kurs=). */
  courseRunId?: string | null;
}>;

const dateFormatter = new Intl.DateTimeFormat("nb-NO", {
  dateStyle: "medium",
  timeZone: "Europe/Oslo",
});

function remainingAbsenceText(hours: number): string {
  return `${hours} t`;
}

const ANSWER_KEY: Readonly<Record<string, AnswerKey>> = {
  attendance: "oppmote",
  pensum: "pensum",
  practice: "praksis",
  exams: "eksamen",
};

function GroupHead({
  deadline,
  done,
  id,
  percentage,
  progress,
  suffix,
  title,
  tone,
}: Readonly<{
  deadline?: string | null;
  done: boolean;
  id: string;
  percentage: number;
  progress: string;
  /** Står etter svaret: «, minst 80 %». */
  suffix?: string;
  title: string;
  tone?: "success" | "danger";
}>) {
  return (
    <span className={styles.requirementGroupHead} data-tone={tone}>
      <Tick done={done} />
      <span className={styles.requirementName}>
        <strong>{title}</strong>
        {deadline ? <small>{deadline}</small> : null}
      </span>
      <span aria-hidden="true" className={styles.requirementBar}>
        <span style={{ width: `${percentage}%` }} />
      </span>
      <span className={styles.requirementCount}>
        <span {...svarProps(ANSWER_KEY[id], { done })}>{progress}</span>
        {suffix}
      </span>
    </span>
  );
}

function SaveButton({ changes }: Readonly<{ changes: number }>) {
  const { pending } = useFormStatus();
  return (
    <button
      className="ds-button"
      data-variant="primary"
      disabled={changes === 0 || pending}
      type="submit"
    >
      {pending ? "Lagrer …" : "Lagre"}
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
  issued = false,
  learning,
  participant,
  notice,
  actions,
  returnPath,
  courseRunId,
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
      // Under kravet så langt. At samlinger gjenstår, er ikke et brudd.
      below:
        recordedSessionCount > 0 && rawRatio < ATTENDANCE_REQUIREMENT_RATIO,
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

  const attendanceDone =
    issued ||
    (attendance.meetsRequirement &&
      attendance.recordedSessionCount === attendance.sessionCount);
  const attendanceText = attendanceAnswer({
    recorded: attendance.recordedSessionCount > 0,
    percentage: attendance.percentage,
    met: attendanceDone,
  });
  const requirementCount = learning.length + 1;
  const doneCount = issued
    ? requirementCount
    : learning.filter((section) => section.done).length +
      (attendanceDone ? 1 : 0);

  function update(sessionId: string, draft: AttendanceDraft) {
    setDrafts((current) => ({ ...current, [sessionId]: draft }));
  }

  return (
    <>
      <header className={styles.profileHero}>
        <div>
          <h1>{participant.studentName}</h1>
          <p>{participant.clubName}</p>
        </div>
        <div className={styles.profileMetrics}>
          <span>
            <small>Krav fullført</small>
            <strong aria-live="polite" {...svarProps("krav")}>
              {requirementCountText(doneCount, requirementCount)}
            </strong>
          </span>
          <span data-tone={attendance.below ? "danger" : "success"}>
            <small>Oppmøte</small>
            <strong aria-live="polite">
              {attendanceText.text}
              {attendance.recordedSessionCount > 0 ? (
                <span className="nivaa-sr-only">
                  {attendance.below ? ", under kravet" : ", krav oppfylt"}
                </span>
              ) : null}
            </strong>
          </span>

          <span>
            <small>Fravær igjen</small>
            <strong aria-live="polite">
              {remainingAbsenceText(attendance.remainingHours)}
            </strong>
          </span>
        </div>
        {actions}
      </header>

      {notice ? (
        <Notice tone={notice === "attendance-saved" ? "success" : "danger"}>
          {NOTICE_TEXT[notice] ??
            "Oppmøtet kunne ikke lagres. Kontroller fraværstimene."}
        </Notice>
      ) : null}

      <section className={styles.moduleSection}>
        <h2>Læringsløp</h2>
        <ol className={styles.requirementTree}>
          <li className={styles.requirementGroup}>
            <a className="nivaa-row-button" href="#oppmote">
              <GroupHead
                done={attendanceDone}
                id="attendance"
                percentage={attendance.percentage}
                progress={attendanceText.text}
                suffix={`, ${ATTENDANCE_MINIMUM_TEXT}`}
                title="Oppmøte"
                tone={attendance.below ? "danger" : "success"}
              />
            </a>
          </li>
          {learning.map((section) => (
            <li className={styles.requirementGroup} key={section.id}>
              <details>
                <summary className="nivaa-row-button">
                  <GroupHead
                    {...section}
                    {...(issued
                      ? { done: true, progress: ANSWER_DONE, percentage: 100 }
                      : {})}
                  />
                </summary>
                <ul className={styles.requirementModules}>
                  {section.groups.map((group) => (
                    <li key={group.id}>
                      {group.title ? (
                        <strong className={styles.requirementModuleHead}>
                          {group.title}
                        </strong>
                      ) : null}
                      <ul className={styles.requirementItems}>
                        {group.items.map((item) => (
                          <li
                            data-state={item.done ? "done" : "open"}
                            key={item.id}
                          >
                            <Link href={item.href}>
                              <span>{item.title}</span>
                              <small>{item.note}</small>
                            </Link>
                          </li>
                        ))}
                      </ul>
                    </li>
                  ))}
                </ul>
              </details>
            </li>
          ))}
        </ol>
      </section>

      <section className={styles.sessionSection}>
        <h2 id="oppmote">Oppmøte</h2>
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
                      <Link
                        href={withTeacherScope(
                          `/teacher/sessions/${session.id}`,
                          courseRunId,
                        )}
                      >
                        <strong>{session.title}</strong>
                      </Link>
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
                      {dirty ? (
                        "Ikke lagret"
                      ) : (
                        <span className="nivaa-sr-only">
                          {session.recorded ? "Registrert" : "Ikke registrert"}
                        </span>
                      )}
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
                          caughtUpAt: session.caughtUpAt,
                          startsAt: session.slotStart,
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
                ? ""
                : `${changes} ${changes === 1 ? "samling" : "samlinger"} ikke lagret`}
            </p>
            <SaveButton changes={changes} />
          </div>
        </form>
      </section>
    </>
  );
}
