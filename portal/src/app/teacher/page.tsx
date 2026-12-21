import Link from "next/link";

import { Status, type StatusTone } from "@/components/ui/Status";
import type { TeacherAssignmentQueueItem } from "@/features/assessment/assignments/teacher-data";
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

const dateFormatter = new Intl.DateTimeFormat("nb-NO", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "Europe/Oslo",
});

const dayFormatter = new Intl.DateTimeFormat("nb-NO", {
  day: "numeric",
  month: "short",
  timeZone: "Europe/Oslo",
});

function statusLabel(status: string): string {
  if (status === "revision_required") return "Må utbedres";
  return "Venter på vurdering";
}

/** Farge alene sier ingenting; Status gir ikon + tekst (VIS-01). */
function statusTone(status: string): StatusTone {
  return status === "revision_required" ? "warning" : "info";
}

function QueueRow({
  index,
  item,
}: Readonly<{ index: number; item: TeacherAssignmentQueueItem }>) {
  return (
    <li>
      <Link href={`/teacher/assignments/${item.submissionId}`}>
        <span className={styles.index} aria-hidden="true">
          {String(index + 1).padStart(2, "0")}
        </span>
        <span className={styles.student}>
          <strong>{item.studentName}</strong>
          <small>{item.clubName}</small>
        </span>
        <span className={styles.assignment}>
          <strong>{item.activityTitle}</strong>
          <small>
            Versjon {item.versionNumber} · {item.courseTitle}
          </small>
        </span>
        {item.effectiveDeadline ? (
          <span className={styles.deadline} data-overdue={item.isOverdue}>
            {item.isOverdue ? (
              <>
                <span aria-hidden="true">⚠</span> Passert frist{" "}
                {dayFormatter.format(new Date(item.effectiveDeadline))}
              </>
            ) : (
              <>Frist {dayFormatter.format(new Date(item.effectiveDeadline))}</>
            )}
          </span>
        ) : null}
        <span className={styles.status}>
          <Status tone={statusTone(item.status)}>
            {statusLabel(item.status)}
          </Status>
        </span>
        <time dateTime={item.updatedAt}>
          {dateFormatter.format(new Date(item.updatedAt))}
        </time>
        <span aria-hidden="true" className={styles.arrow}>
          →
        </span>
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
      title: "Se over deltakerlista",
      detail: `${beforeStart.participants} påmeldt`,
      href: withTeacherScope("/teacher/participants", runId),
      done: null,
    },
    {
      id: "tavle",
      title: "Legg ut en velkomstbeskjed på Tavla",
      detail:
        beforeStart.announcements > 0
          ? `${beforeStart.announcements} ${beforeStart.announcements === 1 ? "beskjed" : "beskjeder"} lagt ut`
          : "Deltakerne ser den på Hjem",
      href: withTeacherScope("/teacher/tavle", runId),
      done: beforeStart.announcements > 0,
    },
    {
      id: "samlinger",
      title: "Sjekk samlingene og programmet",
      detail: `${beforeStart.sessions} ${beforeStart.sessions === 1 ? "samling" : "samlinger"} satt opp`,
      href: withTeacherScope("/teacher/sessions", runId),
      done: null,
    },
    {
      id: "pensum",
      title: "Gå gjennom pensum",
      detail: "Temaene deltakerne skal lese før samling 1",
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
        <span>Første samling {beforeStart.dateLabel}</span>
      </header>
      <p className={styles.beforeStartLead}>Gjør klart før første samling</p>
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
                <small>{step.detail}</small>
              </span>
              <span aria-hidden="true" className={styles.arrow}>
                →
              </span>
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
      detail: allDone
        ? "Alle krav er oppfylt for hele kullet"
        : "Se hvem som mangler noe",
      href: withTeacherScope("/teacher/participants", runId),
      done: allDone,
    },
    {
      id: "diplom",
      title: `${afterEnd.certificates} ${afterEnd.certificates === 1 ? "diplom" : "diplomer"} utstedt`,
      detail: "Deltakerne laster ned diplomet selv",
      href: withTeacherScope("/teacher/participants", runId),
      done:
        afterEnd.certificates > 0 &&
        afterEnd.certificates === afterEnd.completed,
    },
    {
      id: "eksamen",
      title: "Eksamensresultater",
      detail: "Alle registrerte resultater for kullet",
      href: withTeacherScope("/teacher/eksamen", runId),
      done: null,
    },
  ];

  return (
    <section aria-labelledby="end-title" className={styles.beforeStart}>
      <header>
        <h2 id="end-title">Kurset er avsluttet</h2>
        <span>Siste samling {afterEnd.endedLabel}</span>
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
                <small>{step.detail}</small>
              </span>
              <span aria-hidden="true" className={styles.arrow}>
                →
              </span>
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
    .slice(0, 3);
  return (
    <section className={styles.board} aria-labelledby="board-title">
      <header>
        <h2 className={styles.queueTitle} id="board-title">
          Tavle
        </h2>
        <Link href={withTeacherScope("/teacher/tavle", runId)}>
          {announcements.length > 0
            ? `Skriv eller se alle (${announcements.length})`
            : "Skriv en beskjed"}
        </Link>
      </header>
      {shown.length === 0 ? (
        <p className={styles.queueNote}>
          Ingen beskjeder på tavla ennå. Det du skriver, ser deltakerne på Hjem.
        </p>
      ) : (
        <ul>
          {shown.map((item) => (
            <li key={item.id}>
              <strong>
                {item.pinned ? <span>Festet · </span> : null}
                {item.title}
              </strong>
              <small>
                {item.authorName} ·{" "}
                {dayFormatter.format(new Date(item.createdAt))}
              </small>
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

  return (
    <main className={styles.page} id="main-content" tabIndex={-1}>
      {/* LÆR-05: køen er tom — si det, ikke bare vis en tom liste. Vi krever
          at køen FAKTISK er tom: en gammel lenke med ?notice=ko-tom skal ikke
          kunne påstå at alt er vurdert mens det ligger saker i lista. */}
      {query.notice === "ko-tom" && awaitingTeacher.length === 0 ? (
        <p className={styles.queueDone} role="status">
          <span aria-hidden="true">✓</span> Alle innleveringer er vurdert. Godt
          jobbet.
        </p>
      ) : null}

      <header className={styles.hero}>
        <div>
          <p className={styles.eyebrow}>Kurslærer</p>
          <h1>Krever din handling</h1>
          <p>
            Alt som venter på deg, samlet. Tallene teller bare det du selv kan
            gjøre noe med nå.
          </p>
        </div>
        {awaitingTeacher[0] ? (
          <div className={styles.queueCount}>
            <strong>{awaitingTeacher.length}</strong>
            <span>
              {awaitingTeacher.length === 1
                ? "innlevering til vurdering"
                : "innleveringer til vurdering"}
            </span>
            <Link
              className="nivaa-button nivaa-button--primary"
              href={`/teacher/assignments/${awaitingTeacher[0].submissionId}`}
            >
              Start øverst i køen
            </Link>
          </div>
        ) : null}
      </header>

      {beforeStart ? (
        <BeforeStartPanel beforeStart={beforeStart} runId={runId} />
      ) : afterEnd ? (
        <AfterEndPanel afterEnd={afterEnd} runId={runId} />
      ) : null}

      {/* LÆR-01: de fire signalene, uten videre klikk. */}
      <section
        aria-label="Oversikt over hva som venter"
        className={styles.signals}
      >
        {/* Køen står lenger ned på denne siden; det finnes ingen egen
            /teacher/assignments-oversikt å sende læreren til. */}
        <a
          className={styles.signal}
          data-empty={awaitingTeacher.length === 0}
          href="#queue-title"
        >
          <strong>{awaitingTeacher.length}</strong>
          <span>
            {awaitingTeacher.length === 1
              ? "innlevering til vurdering"
              : "innleveringer til vurdering"}
          </span>
        </a>
        <Link
          className={styles.signal}
          href={withTeacherScope("/teacher/practice", runId)}
          data-empty={practiceWaiting === 0}
        >
          <strong>{practiceWaiting}</strong>
          <span>
            {practiceWaiting === 1
              ? "praksisinnsending venter"
              : "praksisinnsendinger venter"}
          </span>
        </Link>
        <Link
          className={styles.signal}
          href={withTeacherScope("/teacher/inbox", runId)}
          data-empty={unreadMessages === 0}
        >
          <strong>{unreadMessages}</strong>
          <span>
            {unreadMessages === 1 ? "ulest melding" : "uleste meldinger"}
          </span>
        </Link>
        <Link
          className={styles.signal}
          data-empty={!sessionMissingAttendance}
          data-warning={Boolean(sessionMissingAttendance) || undefined}
          href={withTeacherScope(
            sessionMissingAttendance
              ? `/teacher/attendance?samling=${sessionMissingAttendance.id}`
              : "/teacher/sessions",
            runId,
          )}
        >
          <strong aria-hidden="true">
            {sessionMissingAttendance ? "⚠" : "✓"}
          </strong>
          <span>
            {sessionMissingAttendance
              ? `Oppmøte mangler for ${sessionMissingAttendance.title}`
              : "Oppmøte er ført for alle avholdte samlinger"}
          </span>
        </Link>
      </section>

      {/* Før start og etter slutt sier signalet «0 innleveringer» det samme
          som en tom kø, så køen vises bare når den har noe i seg. */}
      {(beforeStart || afterEnd) && awaitingTeacher.length === 0 ? null : (
        <section className={styles.queue} aria-labelledby="queue-title">
          <h2 className={styles.queueTitle} id="queue-title">
            Til vurdering
          </h2>
          {awaitingTeacher.length === 0 ? (
            <div className={styles.empty}>
              <h3>Ingen innleveringer venter på deg</h3>
              <p>Nye innleveringer dukker opp her automatisk.</p>
            </div>
          ) : (
            <ol>
              {awaitingTeacher.map((item, index) => (
                <QueueRow index={index} item={item} key={item.submissionId} />
              ))}
            </ol>
          )}
        </section>
      )}

      {/* LÆR-02: det som venter på studenten er ikke lærerens kø. */}
      {awaitingStudent.length > 0 ? (
        <section className={styles.queue} aria-labelledby="waiting-title">
          <h2 className={styles.queueTitle} id="waiting-title">
            Venter på studenten
          </h2>
          <p className={styles.queueNote}>
            Disse er sendt tilbake for utbedring. Du trenger ikke gjøre noe før
            studenten leverer på nytt.
          </p>
          <ol>
            {awaitingStudent.map((item, index) => (
              <QueueRow index={index} item={item} key={item.submissionId} />
            ))}
          </ol>
        </section>
      ) : null}

      <BoardPanel announcements={announcements} runId={runId} />
    </main>
  );
}
