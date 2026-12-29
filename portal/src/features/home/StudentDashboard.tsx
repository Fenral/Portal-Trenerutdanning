import Link from "next/link";

import { Status, type StatusTone } from "@/components/ui/Status";
import type { DiplomaCardData } from "@/features/completion/DiplomaCard";
import { DiplomaPreview } from "@/features/completion/DiplomaPreview";
import { PinIcon } from "@/features/announcements/PinIcon";
import type { Announcement } from "@/features/announcements/announcements";
import type { Pace } from "@/features/courses/pace";
import { PensumLink } from "@/features/learning/PensumLink";
import {
  activityHref,
  opensExternally,
  practiceHref,
  themeHref,
} from "@/features/learning/activity-links";
import { DEADLINE_STATUS_LABEL } from "@/features/learning/deadline-status";
import { ChevronIcon, ExternalIcon } from "@/features/learning/icons";
import type { StudentLearningPathView } from "@/features/learning/student-learning-data";
import type { StudentNotificationList } from "@/features/notifications/student-notifications";
import { describePace } from "@/features/pace/describe-pace";

import { ReminderPrompt } from "@/features/notifications/ReminderPrompt";

import { Celebration } from "./Celebration";
import {
  HOME_LIMITS,
  buildHomeFeed,
  type StudentDashboardView,
  type UrgentItem,
} from "./student-dashboard";

import styles from "./StudentDashboard.module.css";

const EVENT_FORMAT = new Intl.DateTimeFormat("nb-NO", {
  day: "numeric",
  month: "short",
  timeZone: "Europe/Oslo",
});

function whenLabel(item: UrgentItem): string {
  if (item.overdue) return DEADLINE_STATUS_LABEL.overdue;
  if (item.daysLeft === 0) return "Frist i dag";
  if (item.daysLeft === 1) return "Frist i morgen";
  return `Om ${item.daysLeft} dager`;
}

function daysUntilLabel(days: number): string {
  if (days === 0) return "I dag";
  if (days === 1) return "I morgen";
  return `Om ${days} dager`;
}

/**
 * Fargen skal bety noe: på Hjem er det bare Haster og hovedknappen som har
 * sterk farge. Tempostatusen i toppen beholder farge bare når den advarer.
 */
function quietTone(tone: StatusTone): StatusTone {
  return tone === "warning" || tone === "error" ? tone : "neutral";
}

/** En framdriftslinje: etikett og tall på samme linje, tynn stolpe under. */
function ProgressLine({
  label,
  value,
  rest,
  fraction,
  href,
}: Readonly<{
  label: string;
  value: string;
  rest: string;
  fraction: number;
  href: string;
}>) {
  return (
    <li>
      <Link className={`nivaa-row-button ${styles.progressRow}`} href={href}>
        <span className={styles.progressText}>
          <span>{label}</span>
          <span>
            <strong>{value}</strong> {rest}
          </span>
        </span>
        <span aria-hidden="true" className={styles.bar}>
          <span style={{ width: `${Math.round(fraction * 100)}%` }} />
        </span>
      </Link>
    </li>
  );
}

/**
 * Før studiestart: nedtelling til første samling og tre ting å gjøre før
 * den. Står der Haster ellers står; ingen frister haster før kurset er i gang.
 */
function BeforeStartPanel({
  beforeStart,
  firstThemeHref,
  scope,
  sessionHref,
  themes,
}: Readonly<{
  beforeStart: NonNullable<StudentDashboardView["beforeStart"]>;
  firstThemeHref: string | null;
  scope: string;
  sessionHref: string;
  themes: NonNullable<StudentDashboardView["nextSession"]>["themes"];
}>) {
  const themesDone = themes.filter((theme) => theme.done).length;
  const steps: {
    id: string;
    title: string;
    detail?: string | null;
    href: string;
  }[] = [
    {
      id: "studieplan",
      title: "Se læringsløpet",

      href: `/student/studieplan?${scope}`,
    },
    {
      id: "tema",
      title: `Les temaene før ${beforeStart.sessionTitle.toLocaleLowerCase("nb-NO")}`,
      detail:
        themes.length > 0 ? `${themesDone} av ${themes.length} lest` : null,
      href: sessionHref,
    },
    {
      id: "samlinger",
      title: "Sett av datoene for samlingene",

      href: `/student/sessions?${scope}`,
    },
  ];

  return (
    <section aria-labelledby="start-title" className={styles.start}>
      <div className={styles.lead}>
        <span className={styles.rowCopy}>
          <small>{beforeStart.dateLabel}</small>
          <strong id="start-title">
            Studiet starter{" "}
            {beforeStart.daysUntil === 1
              ? "i morgen"
              : `om ${beforeStart.daysUntil} dager`}
          </strong>
        </span>
        {firstThemeHref ? (
          <Link
            className={`nivaa-button nivaa-button--primary ${styles.mainButton}`}
            href={firstThemeHref}
          >
            Begynn
          </Link>
        ) : null}
      </div>
      <p className={styles.subhead}>Før første samling</p>
      <ol className={`nivaa-row-list ${styles.list}`} role="list">
        {steps.map((step, index) => (
          <li key={step.id}>
            <Link className={`nivaa-row-button ${styles.row}`} href={step.href}>
              <span aria-hidden="true" className={styles.stepNumber}>
                {index + 1}
              </span>
              <span className={styles.rowCopy}>
                <strong>{step.title}</strong>
                {step.detail ? <small>{step.detail}</small> : null}
              </span>
              <ChevronIcon className={styles.chevron} />
            </Link>
          </li>
        ))}
      </ol>
    </section>
  );
}

/**
 * Fullført kurs: gratulasjonen og diplomet står øverst, der Haster ellers
 * står (Sivert 20.12.2026: «alt står som fullført og diplom er ferdig utfylt
 * og klar for å laste ned»).
 */
function CompletedPanel({ diploma }: Readonly<{ diploma: DiplomaCardData }>) {
  return (
    <section aria-labelledby="done-title" className={styles.done}>
      <DiplomaPreview diploma={diploma} />
      <div className={styles.doneCopy}>
        <h2 className={styles.doneTitle} id="done-title">
          Gratulerer, du har fullført {diploma.courseTitle}
        </h2>
        <p>Fullført {diploma.completedOnLabel}</p>
        <a
          className={`nivaa-button nivaa-button--primary ${styles.mainButton}`}
          href={diploma.downloadUrl}
        >
          Last ned
        </a>
      </div>
    </section>
  );
}

/**
 * Hjem: svarer på «hva bør jeg gjøre nå?» for kurset som er valgt.
 *
 * Sivert 20.12, ut fra designresearchen (research/design-2026):
 * 1. Én hovedhandling rett under tittelen: den viktigste fristen i Haster med
 *    sin egen knapp, eller «Fortsett der du slapp» når ingenting haster.
 * 2. Mindre på skjermen: tre frister, tre temaer og tre nyheter; resten bak
 *    «Se alle».
 * 3. Små biter: framdrift i læringsløpet og praksis som to korte linjer.
 * 4. Sterk farge bare på Haster og hovedknappen.
 * 5. Store trykkflater: rader og lenker er minst 44 px høye.
 *
 * Rekkefølgen fra PR 51 står: Haster → festet beskjed → Fortsett og Neste
 * samling → status → det rolige. Arbeidskravene i Trener 1 hører til praksis
 * og telles der.
 */
export function StudentDashboard({
  board,
  diploma,
  firstName,
  learningPath,
  view,
  notifications,
  pace,
  showReminderPrompt = false,
  userKey,
}: Readonly<{
  /** Studenten har ikke valgt om påminnelser på e-post ennå. */
  showReminderPrompt?: boolean;
  /** Stabil id for brukeren; feiringen huskes per bruker og kurs. */
  userKey: string;
  board: Readonly<{
    pinned: Announcement | null;
    latest: readonly Announcement[];
    total: number;
  }>;
  diploma?: DiplomaCardData | null;
  firstName: string;
  learningPath: StudentLearningPathView;
  view: StudentDashboardView;
  notifications: StudentNotificationList;
  pace: Pace | null;
}>) {
  const now = new Date();
  const scope = `kurs=${encodeURIComponent(learningPath.courseRunId)}`;
  const { beforeStart, urgent, nextSession, stats } = view;
  const overdueCount = urgent.filter((item) => item.overdue).length;
  const [lead, ...others] = urgent;
  const moreUrgent = others.slice(0, HOME_LIMITS.urgent - 1);
  const hiddenUrgent = urgent.length - 1 - moreUrgent.length;
  const plan = pace ? describePace(pace) : null;
  const next = learningPath.nextActivity;
  const nextPensum =
    next?.pensumActivityId && next.access.state === "open"
      ? (learningPath.activities.find(
          (activity) => activity.id === next.pensumActivityId,
        ) ?? null)
      : null;
  // Ferdig med kurset: diplomet finnes. Da har gratulasjonen hovedknappen.
  const completed = Boolean(diploma);
  // Én hovedknapp på siden: Haster har den når noe haster, ellers Fortsett.
  // Før studiestart har nedtellingen den.
  const continueIsMain = !lead && !beforeStart && !completed;
  const nothingDone = learningPath.completedRequiredCount === 0;
  const continueButton = continueIsMain
    ? "nivaa-button nivaa-button--primary"
    : "nivaa-button nivaa-button--secondary";
  const themes = nextSession?.themes ?? [];
  const feed = buildHomeFeed({
    announcements: board.latest,
    notifications: notifications.items,
    boardHref: `/student/tavle?${scope}`,
    now,
  });
  const studyTrackHref = `/student/studielop?${scope}`;

  return (
    <main className={styles.page} id="main-content" tabIndex={-1}>
      <header className={styles.header}>
        <div>
          <h1>Hei, {firstName}</h1>
        </div>
        {completed ? (
          <Status tone="success">Fullført</Status>
        ) : beforeStart ? (
          <Status tone="neutral">Ikke startet</Status>
        ) : plan ? (
          <Status tone={quietTone(plan.tone)}>{plan.label}</Status>
        ) : null}
      </header>

      {showReminderPrompt && !completed ? <ReminderPrompt /> : null}

      {diploma ? (
        <>
          <Celebration
            courseRunId={learningPath.courseRunId}
            userKey={userKey}
          />
          <CompletedPanel diploma={diploma} />
        </>
      ) : beforeStart ? (
        <BeforeStartPanel
          beforeStart={beforeStart}
          firstThemeHref={
            next ? themeHref(learningPath.courseRunId, next.moduleId) : null
          }
          scope={scope}
          sessionHref={nextSession?.href ?? `/student/sessions?${scope}`}
          themes={themes}
        />
      ) : (
        <section
          aria-labelledby="urgent-title"
          className={styles.urgent}
          data-calm={lead ? undefined : true}
          data-overdue={overdueCount > 0 || undefined}
        >
          <header className={styles.urgentHead}>
            <h2 id="urgent-title">
              {lead || !view.nextDeadline ? "Haster" : "Neste frist"}
            </h2>
          </header>
          {lead ? (
            <>
              <div className={styles.lead}>
                <span className={styles.rowCopy}>
                  <strong>{lead.title}</strong>
                  <span
                    className={styles.leadWhen}
                    data-overdue={lead.overdue || undefined}
                  >
                    {whenLabel(lead)} · {lead.dateLabel}
                  </span>
                </span>
                <Link
                  aria-label={`${lead.actionLabel}: ${lead.title}`}
                  className={`nivaa-button nivaa-button--primary ${styles.mainButton}`}
                  href={lead.href}
                >
                  {lead.actionLabel}
                </Link>
              </div>
              {moreUrgent.length > 0 ? (
                <ul className={`nivaa-row-list ${styles.list}`} role="list">
                  {moreUrgent.map((item) => (
                    <li key={item.id}>
                      <Link
                        className={`nivaa-row-button ${styles.row}`}
                        data-overdue={item.overdue || undefined}
                        href={item.href}
                      >
                        <span className={styles.rowCopy}>
                          <strong>{item.title}</strong>
                        </span>
                        <span className={styles.when}>
                          <strong>{whenLabel(item)}</strong>
                        </span>
                        <ChevronIcon className={styles.chevron} />
                      </Link>
                    </li>
                  ))}
                </ul>
              ) : null}
              {hiddenUrgent > 0 ? (
                <Link
                  className={`nivaa-row-button ${styles.more}`}
                  href={studyTrackHref}
                >
                  Se alle ({urgent.length})
                </Link>
              ) : null}
            </>
          ) : (
            <p className={styles.empty}>
              {view.nextDeadline ? (
                <Link href={view.nextDeadline.href}>
                  {view.nextDeadline.title} {view.nextDeadline.dateLabel}
                </Link>
              ) : (
                "Ingen frister"
              )}
            </p>
          )}
        </section>
      )}

      {board.pinned ? (
        <Link
          aria-label={`Festet beskjed: ${board.pinned.title}`}
          className={`nivaa-row-button ${styles.row} ${styles.pinned}`}
          href={`/student/tavle?${scope}#${board.pinned.id}`}
        >
          <PinIcon />
          <span className={styles.rowCopy}>
            <strong>{board.pinned.title}</strong>
          </span>
          <ChevronIcon className={styles.chevron} />
        </Link>
      ) : null}

      {/* Før start har nedtellingen første tema og første samling, og et
          fullført kurs har ingenting å fortsette på: da ville kortene bare
          gjenta panelet over. */}
      {beforeStart || completed ? null : (
        <div className={styles.grid}>
          <section
            aria-labelledby="continue-title"
            className={styles.card}
            data-main={continueIsMain || undefined}
          >
            <header className={styles.cardHead}>
              <h2 id="continue-title">Neste steg</h2>
            </header>
            {next ? (
              <div className={styles.continue}>
                <span className={styles.rowCopy}>
                  <strong>{nextPensum?.title ?? next.title}</strong>
                </span>
                <div className={styles.buttons}>
                  {nextPensum ? (
                    <>
                      <PensumLink
                        className="nivaa-button nivaa-button--secondary"
                        href={activityHref(learningPath, nextPensum)}
                      >
                        Les
                        <span className="nivaa-sr-only">
                          {" "}
                          pensum (åpnes i ny fane)
                        </span>
                        <ExternalIcon className={styles.buttonIcon} />
                      </PensumLink>
                      <Link
                        className={continueButton}
                        href={activityHref(learningPath, next)}
                        aria-label="Kontrollspørsmål"
                      >
                        Spørsmål
                      </Link>
                    </>
                  ) : opensExternally(next) ? (
                    <PensumLink
                      className={continueButton}
                      href={activityHref(learningPath, next)}
                    >
                      Les
                      <span className="nivaa-sr-only">
                        {" "}
                        pensum (åpnes i ny fane)
                      </span>
                      <ExternalIcon className={styles.buttonIcon} />
                    </PensumLink>
                  ) : (
                    <Link
                      aria-label={`${nothingDone ? "Start" : "Fortsett"}: ${next.title}`}
                      className={continueButton}
                      href={activityHref(learningPath, next)}
                    >
                      {nothingDone ? "Start" : "Fortsett"}
                    </Link>
                  )}
                </div>
              </div>
            ) : (
              <p className={styles.empty}>Alt er gjort</p>
            )}
          </section>

          <section aria-labelledby="session-title" className={styles.card}>
            <header className={styles.cardHead}>
              <h2 id="session-title">Neste samling</h2>
              {nextSession ? (
                <span>{daysUntilLabel(nextSession.daysUntil)}</span>
              ) : null}
            </header>
            {nextSession ? (
              <Link
                className={`nivaa-row-button ${styles.session}`}
                href={nextSession.href}
              >
                <span aria-hidden="true" className={styles.sessionNumber}>
                  {nextSession.number}
                </span>
                <span className={styles.rowCopy}>
                  <strong>{nextSession.scheduleLabel}</strong>
                  <small>{nextSession.title}</small>
                  {themes.length > 0 ? (
                    <small>
                      {themes.filter((theme) => theme.done).length} av{" "}
                      {themes.length} temaer lest
                    </small>
                  ) : null}
                </span>
                <ChevronIcon className={styles.chevron} />
              </Link>
            ) : (
              <p className={styles.empty}>Ingen flere samlinger</p>
            )}
          </section>
        </div>
      )}

      <section aria-labelledby="progress-title" className={styles.progress}>
        <h2 className="nivaa-sr-only" id="progress-title">
          Framdrift
        </h2>
        <ul className={`nivaa-row-list ${styles.progressList}`} role="list">
          <ProgressLine
            fraction={stats.pensum.percentage / 100}
            href={`/student/courses/${learningPath.courseRunId}`}
            label="Pensum"
            rest="lest"
            value={`${stats.pensum.percentage} %`}
          />
          {stats.practice ? (
            <ProgressLine
              fraction={stats.practice.fraction}
              href={practiceHref(learningPath.courseRunId)}
              label="Praksis"
              rest={`av ${stats.practice.required}`}
              value={stats.practice.logged}
            />
          ) : null}
        </ul>
        {view.awaitingReview > 0 ? (
          <p className={styles.review}>{view.awaitingReview} til vurdering</p>
        ) : null}
      </section>

      <section aria-labelledby="news-title" className={styles.news}>
        <header className={styles.cardHead}>
          <h2 id="news-title">Nytt</h2>
          <span className={styles.headLinks}>
            <Link className="nivaa-row-button" href={`/student/tavle?${scope}`}>
              Tavle{board.total > 0 ? ` (${board.total})` : ""}
            </Link>
          </span>
        </header>
        {feed.length === 0 ? (
          <p className={styles.empty}>Ingenting nytt</p>
        ) : (
          <ul className={`nivaa-row-list ${styles.list}`} role="list">
            {feed.map((item) => (
              <li key={item.id}>
                <Link
                  className={`nivaa-row-button ${styles.row}`}
                  href={item.href}
                >
                  <span className={styles.rowCopy}>
                    <strong>{item.title}</strong>
                  </span>
                  <time className={styles.detail} dateTime={item.at}>
                    {EVENT_FORMAT.format(new Date(item.at))}
                  </time>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </main>
  );
}
