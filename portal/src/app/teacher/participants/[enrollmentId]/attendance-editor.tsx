"use client";

import Link from "next/link";
import { Fragment, useEffect, useMemo, useState, type ReactNode } from "react";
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
  caughtUpAt: string | null;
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
        kind?: string;
        completed: boolean;
        required: boolean;
      }>[];
    }>[];
  }>;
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
  /** Erstatter «x av y» der kravet ikke telles i aktiviteter. */
  summary?: string;
  tone?: "success" | "danger";
}>) {
  const percentage = total === 0 ? 0 : Math.round((done / total) * 100);
  const text = summary ?? `${done} av ${total}`;
  return (
    <span className={styles.requirementGroupHead} data-tone={tone}>
      <strong>{title}</strong>
      <span aria-hidden="true" className={styles.requirementBar}>
        <span style={{ width: `${percentage}%` }} />
      </span>
      <span className={styles.requirementCount}>{text}</span>
    </span>
  );
}

type ActivityItem =
  ParticipantAttendanceViewProps["participant"]["modules"][number]["activities"][number];

/** Kravet, med lenke rett til der kurslæreren vurderer eller leser det. */
function ActivityRow({
  activity,
  href,
}: Readonly<{ activity: ActivityItem; href: string }>) {
  const state = activity.completed
    ? "done"
    : activity.required
      ? "open"
      : "optional";
  const content = (
    <>
      <span>{activity.title}</span>
      <small>
        {state === "done"
          ? "Fullført"
          : state === "open"
            ? "Gjenstår"
            : "Valgfri"}
      </small>
    </>
  );
  return (
    <li data-state={state}>
      <Link href={href}>{content}</Link>
    </li>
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
      <a className="nivaa-row-button" href="#oppmote">
        <GroupHead
          done={attendance.percentage}
          summary={`${attendance.percentage} %`}
          title="Oppmøte"
          tone={attendance.meetsRequirement ? "success" : "danger"}
          total={100}
        />
      </a>
    </li>
  );

  function activityHref(activity: ActivityItem): string {
    if (activity.kind === "practice") {
      return withTeacherScope(
        `/teacher/practice/krav/${enrollmentId}/${activity.id}`,
        courseRunId,
      );
    }
    if (activity.kind === "assignment") {
      return `${withTeacherScope("/teacher/eksamen", courseRunId)}#rad-${enrollmentId}`;
    }
    return `${withTeacherScope(
      `/teacher/course?aktivitet=${activity.id}`,
      courseRunId,
    )}#${activity.id}`;
  }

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
            <small>Progresjon</small>
            <strong>{participant.progressPercentage} %</strong>
          </span>
          <span data-tone={attendance.meetsRequirement ? "success" : "danger"}>
            <small>Oppmøte</small>
            <strong aria-live="polite">
              {attendance.percentage} %
              <span className="nivaa-sr-only">
                {attendance.meetsRequirement
                  ? ", krav oppfylt"
                  : ", under kravet"}
              </span>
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
        <p
          className={styles.notice}
          role={notice === "attendance-saved" ? "status" : "alert"}
        >
          {NOTICE_TEXT[notice] ??
            "Oppmøtet kunne ikke lagres. Kontroller fraværstimene."}
        </p>
      ) : null}

      <section className={styles.moduleSection}>
        <h2>Progresjon</h2>
        <ol className={styles.requirementTree}>
          {groups[0]?.key === "oppstart" ? null : attendanceGroup}
          {groups.map((group) => (
            <Fragment key={group.key}>
              <li className={styles.requirementGroup}>
                <details>
                  <summary className="nivaa-row-button">
                    <GroupHead
                      done={group.completedCount}
                      title={group.title}
                      total={group.totalCount}
                    />
                  </summary>
                  <ul className={styles.requirementModules}>
                    {group.modules.map((module) => (
                      <li key={module.id}>
                        <strong className={styles.requirementModuleHead}>
                          {module.title}
                        </strong>
                        <ul className={styles.requirementItems}>
                          {module.activities.map((activity) => (
                            <ActivityRow
                              activity={activity}
                              href={activityHref(activity)}
                              key={activity.id}
                            />
                          ))}
                        </ul>
                      </li>
                    ))}
                  </ul>
                </details>
              </li>
              {group.key === "oppstart" ? attendanceGroup : null}
            </Fragment>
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
