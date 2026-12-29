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
  themeHref,
} from "@/features/learning/activity-links";
import { DEADLINE_STATUS_LABEL } from "@/features/learning/deadline-status";
import { ChevronIcon, ExternalIcon } from "@/features/learning/icons";
import type { StudentLearningPathView } from "@/features/learning/student-learning-data";
import type { StudentNotificationList } from "@/features/notifications/student-notifications";
import { describePace } from "@/features/pace/describe-pace";

import { ReminderPrompt } from "@/features/notifications/ReminderPrompt";

import { Celebration } from "./Celebration";
import { DiplomaProgress } from "./DiplomaProgress";
import type { DiplomaProgress as DiplomaProgressView } from "./diploma-progress";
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

/**
 * Fargen skal bety noe: på Hjem er det bare Haster og hovedknappen som har
 * sterk farge. Tempostatusen i toppen beholder farge bare når den advarer.
 */
function quietTone(tone: StatusTone): StatusTone {
  return tone === "warning" || tone === "error" ? tone : "neutral";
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
      <div className={styles.doneCopy}>
        <h2 className={styles.doneTitle} id="done-title">
          Du har fullført {diploma.courseTitle}
        </h2>
        <p>{diploma.completedOnLabel}</p>
        <a
          className={`nivaa-button nivaa-button--primary ${styles.mainButton}`}
          href={diploma.downloadUrl}
        >
          Last ned
        </a>
      </div>
      <DiplomaPreview diploma={diploma} />
    </section>
  );
}

/**
 * Hjem: hvor langt har jeg kommet, og hva gjør jeg nå?
 *
 * Sivert 29.12.2026: Hjem skal være mye mer visuell og vise veien fram til
 * diplomet sammen med det som er gjort. Diplomet er figuren. Ved siden av
 * (under på mobil) står én hovedhandling og korte rader til det neste:
 * den viktigste fristen når noe haster, ellers neste steg i læringsløpet.
 * Resten ligger ett klikk inn.
 */
export function StudentDashboard({
  board,
  diploma,
  displayName,
  learningPath,
  progress,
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
  displayName: string;
  progress: DiplomaProgressView;
  learningPath: StudentLearningPathView;
  view: StudentDashboardView;
  notifications: StudentNotificationList;
  pace: Pace | null;
}>) {
  const now = new Date();
  const scope = `kurs=${encodeURIComponent(learningPath.courseRunId)}`;
  const { beforeStart, urgent, nextDeadline, nextSession } = view;
  const firstName = displayName.trim().split(/\s+/)[0] || displayName;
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
  const nothingDone = learningPath.completedRequiredCount === 0;
  const continueButton = `nivaa-button nivaa-button--primary ${styles.mainButton}`;
  const themes = nextSession?.themes ?? [];
  const feed = buildHomeFeed({
    announcements: board.latest,
    notifications: notifications.items,
    boardHref: `/student/tavle?${scope}`,
    now,
  });
  const studyTrackHref = `/student/studielop?${scope}`;

  const rowTo = (
    key: string,
    href: string,
    title: string,
    detail: string | null,
    overdue = false,
  ) => (
    <li key={key}>
      <Link
        className={`nivaa-row-button ${styles.row}`}
        data-overdue={overdue || undefined}
        href={href}
      >
        <span className={styles.rowCopy}>{title}</span>
        {detail ? <span className={styles.when}>{detail}</span> : null}
        <ChevronIcon className={styles.chevron} />
      </Link>
    </li>
  );

  return (
    <main className={styles.page} id="main-content" tabIndex={-1}>
      <div className={styles.hero}>
        <header className={styles.header}>
          <h1>
            {completed ? "Gratulerer" : "Hei"}, {firstName}
          </h1>
          {completed ? null : beforeStart ? (
            <Status tone="neutral">Ikke startet</Status>
          ) : plan ? (
            <Status tone={quietTone(plan.tone)}>{plan.label}</Status>
          ) : null}
        </header>

        <DiplomaProgress
          displayName={displayName}
          progress={progress}
          subtitle={
            learningPath.level
              ? `Trener ${learningPath.level}`
              : learningPath.courseTitle
          }
        />

        <div className={styles.side}>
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
            <>
              {lead ? (
                <section aria-labelledby="action-title" className={styles.lead}>
                  <h2 className="nivaa-sr-only" id="action-title">
                    Haster
                  </h2>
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
                    aria-label={`Åpne: ${lead.title}`}
                    className={continueButton}
                    href={lead.href}
                  >
                    Åpne
                  </Link>
                </section>
              ) : (
                <section aria-labelledby="action-title" className={styles.lead}>
                  <h2 className="nivaa-sr-only" id="action-title">
                    Neste steg
                  </h2>
                  {next ? (
                    <>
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
                              aria-label="Kontrollspørsmål"
                              className={continueButton}
                              href={activityHref(learningPath, next)}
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
                    </>
                  ) : (
                    <p className={styles.empty}>
                      {view.awaitingReview > 0
                        ? `${view.awaitingReview} til vurdering`
                        : "Ingenting å gjøre nå"}
                    </p>
                  )}
                </section>
              )}
              <ul className={`nivaa-row-list ${styles.list}`} role="list">
                {moreUrgent.map((item) =>
                  rowTo(
                    item.id,
                    item.href,
                    item.title,
                    whenLabel(item),
                    item.overdue,
                  ),
                )}
                {hiddenUrgent > 0
                  ? rowTo(
                      "alle-frister",
                      studyTrackHref,
                      `Se alle (${urgent.length})`,
                      null,
                    )
                  : null}
                {lead && next && next.id !== lead.id
                  ? rowTo(
                      "neste-steg",
                      next.activityType === "practice"
                        ? activityHref(learningPath, next)
                        : themeHref(learningPath.courseRunId, next.moduleId),
                      nextPensum?.title ?? next.title,
                      null,
                    )
                  : null}
                {!lead && nextDeadline
                  ? rowTo(
                      "neste-frist",
                      nextDeadline.href,
                      nextDeadline.title,
                      nextDeadline.dateLabel,
                    )
                  : null}
                {nextSession
                  ? rowTo(
                      "neste-samling",
                      nextSession.href,
                      nextSession.title,
                      nextSession.scheduleLabel.split(" · ")[0],
                    )
                  : null}
              </ul>
            </>
          )}
        </div>
      </div>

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

      {showReminderPrompt && !completed ? <ReminderPrompt /> : null}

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
