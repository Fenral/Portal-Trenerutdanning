import Link from "next/link";

import type { TeacherAssignmentQueueItem } from "@/features/assessment/assignments/teacher-data";
import { PinIcon } from "@/features/announcements/PinIcon";
import { ChevronIcon } from "@/features/learning/icons";
import { Tick } from "@/features/learning/Tick";
import {
  loadTeacherAfterEnd,
  loadTeacherBeforeStart,
  type TeacherAfterEnd,
  type TeacherBeforeStart,
} from "@/features/teacher-dashboard/before-start";
import type { Announcement } from "@/features/announcements/announcements";
import { loadCourseAnnouncements } from "@/features/announcements/data";
import { loadTeacherDashboard } from "@/features/teacher-dashboard/data";
import { createSupabaseServerClient } from "@/lib/supabase/server";

import styles from "./teacher.module.css";
import { requireTeacherCourseScope } from "@/features/access/teacher-course";
import { withTeacherScope } from "@/features/access/teacher-scope";
import { pageTitle } from "@/lib/brand";

export const metadata = {
  title: pageTitle("Krever din handling"),
};

export const dynamic = "force-dynamic";

const dayFormatter = new Intl.DateTimeFormat("nb-NO", {
  day: "numeric",
  month: "short",
  timeZone: "Europe/Oslo",
});

/** Hvem og hva. Seksjonen sier hva raden venter på; resten står på saken. */
function QueueRow({ item }: Readonly<{ item: TeacherAssignmentQueueItem }>) {
  return (
    <li>
      <Link href={`/teacher/assignments/${item.submissionId}`}>
        <strong>{item.studentName}</strong>
        <span className={styles.assignment}>{item.activityTitle}</span>
        {item.effectiveDeadline ? (
          <span className={styles.deadline} data-overdue={item.isOverdue}>
            {item.isOverdue ? "Utløpt " : ""}
            {dayFormatter.format(new Date(item.effectiveDeadline))}
          </span>
        ) : (
          <span />
        )}
        <ChevronIcon className={styles.arrow} />
      </Link>
    </li>
  );
}

/**
 * Før kursstart: nedtelling og det som bør være klart til første samling.
 * Står over signalene, som er tomme til kurset er i gang.
 */
function BeforeStartPanel({
  beforeStart,
  runId,
}: Readonly<{ beforeStart: TeacherBeforeStart; runId: string | null }>) {
  const steps = [
    {
      id: "deltakere",
      title: `${beforeStart.participants} påmeldt`,
      href: withTeacherScope("/teacher/participants", runId),
      done: null,
    },
    {
      id: "tavle",
      title: "Velkomstbeskjed på tavla",
      href: withTeacherScope("/teacher/tavle", runId),
      done: beforeStart.announcements > 0,
    },
    {
      id: "samlinger",
      title: "Samlinger og program",
      href: withTeacherScope("/teacher/sessions", runId),
      done: null,
    },
    {
      id: "pensum",
      title: "Pensum",
      href: withTeacherScope("/teacher/course", runId),
      done: null,
    },
  ];

  return (
    <section aria-labelledby="start-title" className={styles.beforeStart}>
      <header>
        <h2 id="start-title">
          Kurset starter{" "}
          {beforeStart.daysUntil === 1
            ? "i morgen"
            : `om ${beforeStart.daysUntil} dager`}
        </h2>
        <span>{beforeStart.dateLabel}</span>
      </header>

      <ol className="nivaa-row-list">
        {steps.map((step) => (
          <li key={step.id}>
            <Link className="nivaa-row-button" href={step.href}>
              {step.done === null ? (
                <span aria-hidden="true" className={styles.beforeStartDot} />
              ) : (
                <Tick done={step.done} />
              )}
              <span className={styles.beforeStartCopy}>
                <strong>{step.title}</strong>
              </span>
              <ChevronIcon className={styles.arrow} />
            </Link>
          </li>
        ))}
      </ol>
    </section>
  );
}

/**
 * Kurset er avsluttet: hvor mange som fullførte, og veien til deltakerne og
 * eksamensresultatene. Står over signalene, som er tomme når kurset er ferdig.
 */
function AfterEndPanel({
  afterEnd,
  runId,
}: Readonly<{ afterEnd: TeacherAfterEnd; runId: string | null }>) {
  const allDone =
    afterEnd.participants > 0 && afterEnd.completed === afterEnd.participants;
  const steps = [
    {
      id: "fullfort",
      title: `${afterEnd.completed} av ${afterEnd.participants} har fullført`,
      href: withTeacherScope("/teacher/participants", runId),
      done: allDone,
    },
    {
      id: "diplom",
      title: `${afterEnd.certificates} ${afterEnd.certificates === 1 ? "diplom" : "diplomer"} utstedt`,
      href: withTeacherScope("/teacher/participants", runId),
      done:
        afterEnd.certificates > 0 &&
        afterEnd.certificates === afterEnd.completed,
    },
    {
      id: "eksamen",
      title: "Eksamensresultater",
      href: withTeacherScope("/teacher/eksamen", runId),
      done: null,
    },
  ];

  return (
    <section aria-labelledby="end-title" className={styles.beforeStart}>
      <header>
        <h2 id="end-title">Avsluttet</h2>
        <span>{afterEnd.endedLabel}</span>
      </header>
      <ol className="nivaa-row-list">
        {steps.map((step) => (
          <li key={step.id}>
            <Link className="nivaa-row-button" href={step.href}>
              {step.done === null ? (
                <span aria-hidden="true" className={styles.beforeStartDot} />
              ) : (
                <Tick done={step.done} />
              )}
              <span className={styles.beforeStartCopy}>
                <strong>{step.title}</strong>
              </span>
              <ChevronIcon className={styles.arrow} />
            </Link>
          </li>
        ))}
      </ol>
    </section>
  );
}

/**
 * Tavla står på Hjem, ikke som eget menypunkt (Sivert 21.12.2026), slik
 * deltakeren også ser den på Hjem. Festede først, så de nyeste.
 */
function BoardPanel({
  announcements,
  runId,
}: Readonly<{ announcements: readonly Announcement[]; runId: string | null }>) {
  const shown = [...announcements]
    .sort((a, b) => Number(b.pinned) - Number(a.pinned))
    .slice(0, 1);
  return (
    <section className={styles.board} aria-labelledby="board-title">
      <header>
        <h2 id="board-title">Tavle</h2>
        <Link
          className="nivaa-row-button"
          href={withTeacherScope("/teacher/tavle", runId)}
        >
          {announcements.length > 0
            ? `Åpne (${announcements.length})`
            : "Ny beskjed"}
        </Link>
      </header>
      {shown.length === 0 ? null : (
        <ul>
          {shown.map((item) => (
            <li key={item.id}>
              <Link
                className="nivaa-row-button"
                href={`${withTeacherScope("/teacher/tavle", runId)}#${item.id}`}
              >
                <strong>
                  {item.pinned ? <PinIcon /> : null}
                  {item.title}
                </strong>
                <small>{dayFormatter.format(new Date(item.createdAt))}</small>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export default async function TeacherPage({
  searchParams,
}: Readonly<{
  searchParams: Promise<Record<string, string | undefined>>;
}>) {
  const query = await searchParams;
  const client = await createSupabaseServerClient();
  const access = await requireTeacherCourseScope(client, "/teacher", query);
  const runId = access.run?.id ?? null;
  const [dashboard, beforeStart, afterEnd, announcements] = await Promise.all([
    loadTeacherDashboard(client, access.run?.id ?? null),
    loadTeacherBeforeStart(client, access.run),
    loadTeacherAfterEnd(client, access.run),
    runId ? loadCourseAnnouncements(client, runId) : Promise.resolve([]),
  ]);
  const {
    awaitingTeacher,
    awaitingStudent,
    practiceWaiting,
    unreadMessages,
    sessionMissingAttendance,
  } = dashboard;
  const signals = [
    {
      label: "Praksis til godkjenning",
      count: practiceWaiting,
      href: "/teacher/practice",
      warning: false,
      show: practiceWaiting > 0,
    },
    {
      label: "Uleste meldinger",
      count: unreadMessages,
      href: "/teacher/inbox",
      warning: false,
      show: unreadMessages > 0,
    },
    {
      label: `Oppmøte mangler: ${sessionMissingAttendance?.title}`,
      count: 0,
      href: `/teacher/attendance?samling=${sessionMissingAttendance?.id}`,
      warning: true,
      show: Boolean(sessionMissingAttendance),
    },
  ].filter((signal) => signal.show);

  return (
    <main className={styles.page} id="main-content" tabIndex={-1}>
      {/* LÆR-05: køen er tom — si det, ikke bare vis en tom liste. Vi krever
          at køen FAKTISK er tom: en gammel lenke med ?notice=ko-tom skal ikke
          kunne påstå at alt er vurdert mens det ligger saker i lista. */}
      {query.notice === "ko-tom" && awaitingTeacher.length === 0 ? (
        <p className={styles.queueDone} role="status">
          Alle innleveringer er vurdert.
        </p>
      ) : null}

      <h1 className={styles.title}>Krever din handling</h1>

      {beforeStart ? (
        <BeforeStartPanel beforeStart={beforeStart} runId={runId} />
      ) : afterEnd ? (
        <AfterEndPanel afterEnd={afterEnd} runId={runId} />
      ) : null}

      {/* LÆR-01: bare signalene som krever noe. Vurderingskøen har egen liste
          under, og nuller sier ingenting. */}
      {signals.length > 0 ? (
        <ul aria-label="Venter på deg" className={styles.signals}>
          {signals.map((signal) => (
            <li key={signal.href}>
              <Link
                className={`nivaa-row-button ${styles.signal}`}
                data-warning={signal.warning || undefined}
                href={withTeacherScope(signal.href, runId)}
              >
                <span>{signal.label}</span>
                {signal.count ? <strong>{signal.count}</strong> : null}
                <ChevronIcon className={styles.arrow} />
              </Link>
            </li>
          ))}
        </ul>
      ) : null}

      {awaitingTeacher.length > 0 ? (
        <section className={styles.queue} aria-labelledby="queue-title">
          <h2 className={styles.queueTitle} id="queue-title">
            Til vurdering <span>{awaitingTeacher.length}</span>
          </h2>
          <ol>
            {awaitingTeacher.map((item) => (
              <QueueRow item={item} key={item.submissionId} />
            ))}
          </ol>
        </section>
      ) : signals.length === 0 && !beforeStart && !afterEnd ? (
        <p className={styles.allDone}>Ingenting venter på deg.</p>
      ) : null}

      {/* LÆR-02: det som venter på studenten er ikke lærerens kø. */}
      {awaitingStudent.length > 0 ? (
        <details className={`${styles.queue} ${styles.waiting}`}>
          <summary>
            <h2 className={styles.queueTitle}>
              Venter på studenten <span>{awaitingStudent.length}</span>
            </h2>
            <ChevronIcon className={styles.arrow} />
          </summary>
          <ol>
            {awaitingStudent.map((item) => (
              <QueueRow item={item} key={item.submissionId} />
            ))}
          </ol>
        </details>
      ) : null}

      <BoardPanel announcements={announcements} runId={runId} />
    </main>
  );
}
