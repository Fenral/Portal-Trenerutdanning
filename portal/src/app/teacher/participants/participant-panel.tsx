"use client";

import Link from "next/link";
import { useEffect, useRef } from "react";

import { Progress } from "@/components/ui/Progress";
import { Status } from "@/components/ui/Status";
import { withTeacherScope } from "@/features/access/teacher-scope";
import type { ParticipantFigures } from "@/features/attendance/participant-table-data";
import type { TeacherParticipantListItem } from "@/features/attendance/teacher-data";
import { ExamResultForm } from "@/features/exams/ExamResultForm";
import type { FollowUpSignal } from "@/features/pace/follow-up";
import { formatHours } from "@/features/practice/plan-model";

import styles from "./participants.module.css";

/** Sidefeltet ved deltakertabellen: grunnene, kravene og eksamenene til én. */
export function ParticipantPanel({
  figures,
  id,
  onClose,
  participant,
  signal,
}: Readonly<{
  figures: ParticipantFigures;
  id: string;
  onClose: () => void;
  participant: TeacherParticipantListItem;
  signal: FollowUpSignal;
}>) {
  const { courseRunId, enrollmentId, studentName } = participant;
  const headingRef = useRef<HTMLHeadingElement>(null);

  // Feltet kommer etter tabellen i dokumentet; fokus viser hvor det åpnet.
  useEffect(() => {
    headingRef.current?.focus({ preventScroll: true });
  }, []);

  return (
    <aside aria-label="Valgt deltaker" className={styles.panel} id={id}>
      <header>
        <div>
          <h2 ref={headingRef} tabIndex={-1}>
            {studentName}
          </h2>
          <p>{participant.clubName}</p>
        </div>
        <button
          aria-label={`Lukk ${studentName}`}
          className={styles.close}
          onClick={onClose}
          type="button"
        >
          <svg aria-hidden="true" viewBox="0 0 20 20">
            <path d="M5 5l10 10M15 5L5 15" />
          </svg>
        </button>
      </header>

      <Status tone={signal.tone}>{signal.label}</Status>
      {signal.reasons.length > 0 ? (
        <ul className={styles.reasons}>
          {signal.reasons.map((reason) => (
            <li key={reason.detail}>{reason.detail}</li>
          ))}
        </ul>
      ) : null}

      <div className={styles.bars}>
        <Progress label="Oppmøte" value={participant.attendancePercentage} />
        {figures.pensumPercentage === null ? null : (
          <Progress label="Pensum" value={figures.pensumPercentage} />
        )}
        {figures.practice ? (
          <Progress
            label={`Praksis, ${formatHours(figures.practice.loggedMinutes)} av ${formatHours(figures.practice.requiredMinutes)} t`}
            value={
              (figures.practice.loggedMinutes /
                figures.practice.requiredMinutes) *
              100
            }
          />
        ) : null}
      </div>

      {figures.exams.length > 0 ? (
        <>
          <h3>Eksamen</h3>
          <ul className={styles.panelExams}>
            {figures.exams.map((exam) => (
              <li key={exam.activityId}>
                <div>
                  <span>{exam.title}</span>
                  {exam.reviewHref ? (
                    <Link
                      aria-label={`${exam.title}: ${exam.label}`}
                      href={exam.reviewHref}
                    >
                      <Status tone={exam.tone}>{exam.label}</Status>
                    </Link>
                  ) : (
                    <Status tone={exam.tone}>{exam.label}</Status>
                  )}
                </div>
                {exam.comment && exam.tone === "error" ? (
                  <p>{exam.comment}</p>
                ) : null}
                {exam.registerHere ? (
                  <details>
                    <summary>{exam.passed ? "Endre" : "Registrer"}</summary>
                    <ExamResultForm
                      activityId={exam.activityId}
                      enrollmentId={enrollmentId}
                      examTitle={exam.title}
                      returnTo="participants"
                      studentName={studentName}
                    />
                  </details>
                ) : null}
              </li>
            ))}
          </ul>
        </>
      ) : null}

      <div className={styles.panelActions}>
        <Link
          className="nivaa-button nivaa-button--secondary"
          href={withTeacherScope(
            `/teacher/participants/${enrollmentId}`,
            courseRunId,
          )}
        >
          Profil
        </Link>
        <Link
          className="nivaa-button nivaa-button--secondary"
          href={withTeacherScope(`/teacher/inbox/${enrollmentId}`, courseRunId)}
        >
          Melding
        </Link>
      </div>
    </aside>
  );
}
