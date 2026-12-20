import Link from "next/link";

import { Status, type StatusTone } from "@/components/ui/Status";
import type { DiplomaCardData } from "@/features/completion/DiplomaCard";
import { PinIcon } from "@/features/announcements/PinIcon";
import boardStyles from "@/features/announcements/Announcements.module.css";
import type { Announcement } from "@/features/announcements/announcements";
import type { Pace } from "@/features/courses/pace";
import { PensumLink } from "@/features/learning/PensumLink";
import { Tick } from "@/features/learning/Tick";
import {
  activityHref,
  opensExternally,
  practiceHref,
  themeHref,
} from "@/features/learning/activity-links";
import { DEADLINE_STATUS_LABEL } from "@/features/learning/deadline-status";
import { ExternalIcon } from "@/features/learning/icons";
import type { StudentLearningPathView } from "@/features/learning/student-learning-data";
import type { StudentNotificationList } from "@/features/notifications/student-notifications";
import { describePace } from "@/features/pace/describe-pace";

import { Celebration } from "./Celebration";
import {
  HOME_LIMITS,
  URGENT_WINDOW_DAYS,
  buildHomeFeed,
  fractionOf,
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
  const steps = [
    {
      id: "studieplan",
      title: "Les studieplanen",
      detail: "Hva du må gjøre for å bestå: praksis, arbeidskrav og eksamen",
      href: `/student/studieplan?${scope}`,
    },
    {
      id: "tema",
      title: `Les temaene før ${beforeStart.sessionTitle.toLocaleLowerCase("nb-NO")}`,
      detail:
        themes.length > 0
          ? `${themesDone} av ${themes.length} lest`
          : "Pensum ligger klart i læringsløpet",
      href: sessionHref,
    },
    {
      id: "samlinger",
      title: "Sett av datoene for samlingene",
      detail: "Alle samlingene med tid og sted",
      href: `/student/sessions?${scope}`,
    },
  ];

  return (
    <section aria-labelledby="start-title" className={styles.start}>
      <div className={styles.lead}>
        <span className={styles.rowCopy}>
          <small>
            {beforeStart.sessionTitle} · {beforeStart.dateLabel}
            {beforeStart.locationText ? ` · ${beforeStart.locationText}` : ""}
          </small>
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
            Begynn på første tema
          </Link>
        ) : null}
      </div>
      <p className={styles.subhead}>Gjør dette før første samling</p>
      <ol className={`nivaa-row-list ${styles.list}`} role="list">
        {steps.map((step, index) => (
          <li key={step.id}>
            <Link className={`nivaa-row-button ${styles.row}`} href={step.href}>
              <span aria-hidden="true" className={styles.stepNumber}>
                {index + 1}
              </span>
              <span className={styles.rowCopy}>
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
 * Fullført kurs: gratulasjonen og diplomet står øverst, der Haster ellers
 * står (Sivert 20.12.2026: «alt står som fullført og diplom er ferdig utfylt
 * og klar for å laste ned»).
 */
function CompletedPanel({
  diploma,
  scope,
}: Readonly<{ diploma: DiplomaCardData; scope: string }>) {
  return (
    <section aria-labelledby="done-title" className={styles.done}>
      <div className={styles.lead}>
        <span className={styles.rowCopy}>
          <small>
            Fullført {diploma.completedOnLabel} · Diplomnr.{" "}
            {diploma.certificateNumber}
          </small>
          <h2 className={styles.doneTitle} id="done-title">
            Gratulerer, du har fullført {diploma.courseTitle}
          </h2>
        </span>
        <a
          className={`nivaa-button nivaa-button--primary ${styles.mainButton}`}
          href={diploma.downloadUrl}
        >
          Last ned diplom
        </a>
      </div>
      <p className={styles.doneText}>
        Alle krav er oppfylt: pensum, praksis, eksamen og oppmøte. Diplomet
        ligger også under{" "}
        <Link href="/student/certificates">Mine diplomer</Link>, og hele løpet
        ditt står i{" "}
        <Link href={`/student/studielop?${scope}`}>Studieløpet</Link>.
      </p>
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
  userKey,
}: Readonly<{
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
  const nothingDone = stats.steps.done === 0;
  const continueButton = continueIsMain
    ? "nivaa-button nivaa-button--primary"
    : "nivaa-button nivaa-button--secondary";
  const themes = nextSession?.themes ?? [];
  const shownThemes = themes.slice(0, HOME_LIMITS.themes);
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
          <p className={styles.eyebrow}>{learningPath.courseTitle}</p>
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

      {diploma ? (
        <>
          <Celebration
            courseRunId={learningPath.courseRunId}
            userKey={userKey}
          />
          <CompletedPanel diploma={diploma} scope={scope} />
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
            <h2 id="urgent-title">Haster</h2>
            {lead ? (
              <span className={styles.urgentCount}>
                {overdueCount > 0
                  ? `${overdueCount} har passert fristen`
                  : `${urgent.length} ${urgent.length === 1 ? "frist" : "frister"} de neste ${URGENT_WINDOW_DAYS} dagene`}
              </span>
            ) : null}
          </header>
          {lead ? (
            <>
              <div className={styles.lead}>
                <span className={styles.rowCopy}>
                  <small>
                    {lead.kindLabel}
                    {lead.revision ? " · må leveres på nytt" : ""} · Frist{" "}
                    {lead.dateLabel}
                  </small>
                  <strong>{lead.title}</strong>
                  <span
                    className={styles.leadWhen}
                    data-overdue={lead.overdue || undefined}
                  >
                    {whenLabel(lead)}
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
                          <small>
                            {item.kindLabel}
                            {item.revision ? " · må leveres på nytt" : ""}
                          </small>
                          <strong>{item.title}</strong>
                        </span>
                        <span className={styles.when}>
                          <strong>{whenLabel(item)}</strong>
                          <small>Frist {item.dateLabel}</small>
                        </span>
                        <span aria-hidden="true" className={styles.arrow}>
                          →
                        </span>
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
                  Se alle {urgent.length} frister
                </Link>
              ) : null}
            </>
          ) : (
            <p className={styles.empty}>
              Ingen frister de neste {URGENT_WINDOW_DAYS} dagene.{" "}
              <Link href={studyTrackHref}>Se hele studieløpet</Link>
            </p>
          )}
        </section>
      )}

      {board.pinned ? (
        <aside
          aria-label="Festet beskjed"
          className={`${boardStyles.pinned} ${styles.pinned}`}
        >
          <PinIcon />
          <div className={boardStyles.pinnedCopy}>
            <strong>{board.pinned.title}</strong>
            {board.pinned.body ? (
              <p className={styles.clamp}>{board.pinned.body}</p>
            ) : null}
            <span className={boardStyles.meta}>
              {board.pinned.authorName} ·{" "}
              {EVENT_FORMAT.format(new Date(board.pinned.createdAt))}
              {" · "}
              <Link href={`/student/tavle?${scope}`}>Les hele</Link>
            </span>
            {board.pinned.linkUrl ? (
              <a
                className={boardStyles.linkOut}
                href={board.pinned.linkUrl}
                rel="noreferrer"
                target="_blank"
              >
                Åpne lenken
                <span className="nivaa-sr-only"> (åpnes i ny fane)</span>
              </a>
            ) : null}
          </div>
        </aside>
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
              <h2 id="continue-title">
                {nothingDone ? "Start her" : "Fortsett der du slapp"}
              </h2>
            </header>
            {next ? (
              <div className={styles.continue}>
                <span className={styles.rowCopy}>
                  <small>
                    <Link
                      href={themeHref(learningPath.courseRunId, next.moduleId)}
                    >
                      {next.moduleTitle}
                    </Link>
                  </small>
                  <strong>{nextPensum?.title ?? next.title}</strong>
                </span>
                <div className={styles.buttons}>
                  {nextPensum ? (
                    <>
                      <PensumLink
                        className="nivaa-button nivaa-button--secondary"
                        href={activityHref(learningPath, nextPensum)}
                      >
                        Åpne pensum
                        <span className="nivaa-sr-only">
                          {" "}
                          (åpnes i ny fane)
                        </span>
                        <ExternalIcon className={styles.buttonIcon} />
                      </PensumLink>
                      <Link
                        className={continueButton}
                        href={activityHref(learningPath, next)}
                      >
                        Kontrollspørsmål
                      </Link>
                    </>
                  ) : opensExternally(next) ? (
                    <PensumLink
                      className={continueButton}
                      href={activityHref(learningPath, next)}
                    >
                      Åpne pensum
                      <span className="nivaa-sr-only"> (åpnes i ny fane)</span>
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
              <p className={styles.empty}>
                Alt obligatorisk i læringsløpet er gjort.{" "}
                <Link href={`/student/studieplan?${scope}`}>
                  Se studieplanen
                </Link>
              </p>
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
              <>
                <Link
                  className={`nivaa-row-button ${styles.session}`}
                  href={nextSession.href}
                >
                  <span aria-hidden="true" className={styles.sessionNumber}>
                    {nextSession.number}
                  </span>
                  <span className={styles.rowCopy}>
                    <strong>{nextSession.title}</strong>
                    <small>
                      {nextSession.scheduleLabel}
                      {nextSession.locationText
                        ? ` · ${nextSession.locationText}`
                        : ""}
                    </small>
                  </span>
                </Link>
                {shownThemes.length > 0 ? (
                  <>
                    <p className={styles.subhead}>
                      Les før samlingen ·{" "}
                      {themes.filter((theme) => theme.done).length} av{" "}
                      {themes.length}
                    </p>
                    <ul
                      className={`nivaa-row-list ${styles.themes}`}
                      role="list"
                    >
                      {shownThemes.map((theme) => (
                        <li key={theme.id}>
                          <Link className="nivaa-row-button" href={theme.href}>
                            <Tick done={theme.done} />
                            <span>{theme.title}</span>
                          </Link>
                        </li>
                      ))}
                    </ul>
                    {themes.length > shownThemes.length ? (
                      <Link
                        className={`nivaa-row-button ${styles.more}`}
                        href={nextSession.href}
                      >
                        Se alle {themes.length} temaene
                      </Link>
                    ) : null}
                  </>
                ) : null}
              </>
            ) : (
              <p className={styles.empty}>
                Ingen flere samlinger er satt opp.{" "}
                <Link href={`/student/sessions?${scope}`}>Se samlingene</Link>
              </p>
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
            fraction={fractionOf(stats.steps.done, stats.steps.total)}
            href={studyTrackHref}
            label="Læringsløpet"
            rest={`av ${stats.steps.total} krav`}
            value={String(stats.steps.done)}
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
          <p className={styles.review}>
            {view.awaitingReview}{" "}
            {view.awaitingReview === 1 ? "innlevering" : "innleveringer"} hos
            kurslærer til vurdering
          </p>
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
          <p className={styles.empty}>
            {board.pinned
              ? "Ingen andre beskjeder eller vurderinger."
              : "Ingen nye beskjeder eller vurderinger."}
          </p>
        ) : (
          <ul className={`nivaa-row-list ${styles.list}`} role="list">
            {feed.map((item) => (
              <li key={item.id}>
                <Link
                  className={`nivaa-row-button ${styles.row}`}
                  href={item.href}
                >
                  <span className={styles.rowCopy}>
                    <small>
                      {item.label} ·{" "}
                      <time dateTime={item.at}>
                        {EVENT_FORMAT.format(new Date(item.at))}
                      </time>
                    </small>
                    <strong>{item.title}</strong>
                  </span>
                  {item.detail ? (
                    <span className={styles.detail}>{item.detail}</span>
                  ) : null}
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </main>
  );
}
