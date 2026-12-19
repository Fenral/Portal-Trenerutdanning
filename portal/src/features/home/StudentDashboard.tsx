import Link from "next/link";

import { Status } from "@/components/ui/Status";
import {
  DiplomaCard,
  type DiplomaCardData,
} from "@/features/completion/DiplomaCard";
import { PinIcon } from "@/features/announcements/PinIcon";
import boardStyles from "@/features/announcements/Announcements.module.css";
import {
  type Announcement,
  isRecent,
} from "@/features/announcements/announcements";
import type { Pace } from "@/features/courses/pace";
import { PensumLink } from "@/features/learning/PensumLink";
import { Tick } from "@/features/learning/Tick";
import {
  activityHref,
  opensExternally,
  themeHref,
} from "@/features/learning/activity-links";
import { DEADLINE_STATUS_LABEL } from "@/features/learning/deadline-status";
import { requirementProgressRest } from "@/features/learning/progress";
import { ExternalIcon } from "@/features/learning/icons";
import type { StudentLearningPathView } from "@/features/learning/student-learning-data";
import type { StudentNotificationList } from "@/features/notifications/student-notifications";
import { describePace } from "@/features/pace/describe-pace";

import {
  URGENT_WINDOW_DAYS,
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
 * Hjem: et tett dashbord for kurset som er valgt. Svarer på «hva bør jeg gjøre
 * nå?», i fallende viktighet: Haster øverst og tydeligst, så det du skal
 * gjøre videre (Fortsett, Neste samling), så status for pensum og praksis, og
 * til slutt det rolige (Tavle, Nytt for deg). Arbeidskravene i Trener 1 hører
 * til praksis og telles der, ikke i en egen boks.
 */
export function StudentDashboard({
  board,
  diploma,
  firstName,
  learningPath,
  view,
  notifications,
  pace,
}: Readonly<{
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
  const { urgent, nextSession, stats } = view;
  const overdueCount = urgent.filter((item) => item.overdue).length;
  const plan = pace ? describePace(pace) : null;
  const next = learningPath.nextActivity;
  const nextPensum =
    next?.pensumActivityId && next.access.state === "open"
      ? (learningPath.activities.find(
          (activity) => activity.id === next.pensumActivityId,
        ) ?? null)
      : null;

  return (
    <main className={styles.page} id="main-content" tabIndex={-1}>
      <header className={styles.header}>
        <div>
          <p className={styles.eyebrow}>{learningPath.courseTitle}</p>
          <h1>Hei, {firstName}</h1>
        </div>
        {plan ? <Status tone={plan.tone}>{plan.label}</Status> : null}
      </header>

      <section
        aria-labelledby="urgent-title"
        className={styles.urgent}
        data-calm={urgent.length === 0 || undefined}
        data-overdue={overdueCount > 0 || undefined}
      >
        <header className={styles.urgentHead}>
          <h2 id="urgent-title">Haster</h2>
          {urgent.length > 0 ? (
            <span className={styles.urgentCount}>
              {overdueCount > 0
                ? `${overdueCount} har passert fristen`
                : `${urgent.length} ${urgent.length === 1 ? "frist" : "frister"} de neste ${URGENT_WINDOW_DAYS} dagene`}
            </span>
          ) : null}
        </header>
        {urgent.length === 0 ? (
          <p className={styles.empty}>
            Ingen frister de neste {URGENT_WINDOW_DAYS} dagene.{" "}
            <Link href={`/student/studielop?${scope}`}>
              Se hele studieløpet
            </Link>
          </p>
        ) : (
          <ul className={styles.list} role="list">
            {urgent.map((item) => (
              <li key={item.id}>
                <Link
                  className={styles.row}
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
        )}
      </section>

      {board.pinned ? (
        <aside aria-label="Festet beskjed" className={boardStyles.pinned}>
          <PinIcon />
          <div className={boardStyles.pinnedCopy}>
            <strong>{board.pinned.title}</strong>
            {board.pinned.body ? <p>{board.pinned.body}</p> : null}
            <span className={boardStyles.meta}>
              {board.pinned.authorName} ·{" "}
              {EVENT_FORMAT.format(new Date(board.pinned.createdAt))}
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

      {diploma ? <DiplomaCard diploma={diploma} /> : null}

      <div className={styles.grid}>
        <section
          aria-labelledby="continue-title"
          className={`${styles.card} ${styles.primary}`}
        >
          <header className={styles.cardHead}>
            <h2 id="continue-title">Fortsett der du slapp</h2>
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
                      <span className="nivaa-sr-only"> (åpnes i ny fane)</span>
                      <ExternalIcon className={styles.buttonIcon} />
                    </PensumLink>
                    <Link
                      className="nivaa-button nivaa-button--primary"
                      href={activityHref(learningPath, next)}
                    >
                      Kontrollspørsmål
                    </Link>
                  </>
                ) : opensExternally(next) ? (
                  <PensumLink
                    className="nivaa-button nivaa-button--primary"
                    href={activityHref(learningPath, next)}
                  >
                    Åpne pensum
                    <span className="nivaa-sr-only"> (åpnes i ny fane)</span>
                    <ExternalIcon className={styles.buttonIcon} />
                  </PensumLink>
                ) : (
                  <Link
                    aria-label={`Fortsett: ${next.title}`}
                    className="nivaa-button nivaa-button--primary"
                    href={activityHref(learningPath, next)}
                  >
                    Fortsett
                  </Link>
                )}
              </div>
            </div>
          ) : (
            <p className={styles.empty}>
              Alt obligatorisk i pensum er gjort.{" "}
              <Link href={`/student/courses/${learningPath.courseRunId}`}>
                Gå til pensum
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
              <Link className={styles.session} href={nextSession.href}>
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
              {nextSession.themes.length > 0 ? (
                <>
                  <p className={styles.subhead}>Les før samlingen</p>
                  <ul className={styles.themes} role="list">
                    {nextSession.themes.map((theme) => (
                      <li key={theme.id}>
                        <Link href={theme.href}>
                          <Tick done={theme.done} />
                          <span>{theme.title}</span>
                        </Link>
                      </li>
                    ))}
                  </ul>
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

      <dl className={styles.stats} aria-label="Status i tall">
        <div>
          <dt>Fremdrift</dt>
          <dd>
            <strong>{stats.steps.done}</strong>
            {requirementProgressRest(stats.steps.total)}
          </dd>
        </div>
        {stats.practice ? (
          <div>
            <dt>Praksis</dt>
            <dd>
              <strong>{stats.practice.logged}</strong> av{" "}
              {stats.practice.required}
            </dd>
          </div>
        ) : null}
        <div>
          <dt>Til vurdering</dt>
          <dd>
            <strong>{view.awaitingReview}</strong> hos kurslærer
          </dd>
        </div>
      </dl>

      <div className={styles.grid}>
        <section
          aria-labelledby="board-title"
          className={`${styles.card} ${styles.quiet}`}
        >
          <header className={styles.cardHead}>
            <h2 id="board-title">Tavle</h2>
            {board.total > 0 ? (
              <Link href={`/student/tavle?${scope}`}>
                Se alle ({board.total})
              </Link>
            ) : null}
          </header>
          {board.latest.length === 0 ? (
            <p className={styles.empty}>
              {board.pinned
                ? "Ingen andre beskjeder."
                : "Ingen beskjeder ennå."}
            </p>
          ) : (
            <ul className={styles.list} role="list">
              {board.latest.map((item) => (
                <li key={item.id}>
                  <Link className={styles.row} href={`/student/tavle?${scope}`}>
                    <span className={styles.rowCopy}>
                      <small>
                        {item.authorName} ·{" "}
                        {EVENT_FORMAT.format(new Date(item.createdAt))}
                      </small>
                      <strong>{item.title}</strong>
                    </span>
                    {isRecent(item, now) ? (
                      <Status tone="info">Ny</Status>
                    ) : null}
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section
          aria-labelledby="news-title"
          className={`${styles.card} ${styles.quiet}`}
        >
          <header className={styles.cardHead}>
            <h2 id="news-title">Nytt for deg</h2>
            <span>Siste 30 dager</span>
          </header>
          {notifications.items.length === 0 ? (
            <p className={styles.empty}>
              Ingen nye vurderinger eller meldinger.
            </p>
          ) : (
            <ul className={styles.list} role="list">
              {notifications.items.slice(0, 4).map((notification) => (
                <li key={notification.id}>
                  <Link className={styles.row} href={notification.href}>
                    <span className={styles.rowCopy}>
                      <small>
                        {notification.label} ·{" "}
                        <time dateTime={notification.at}>
                          {EVENT_FORMAT.format(new Date(notification.at))}
                        </time>
                      </small>
                      <strong>{notification.title}</strong>
                    </span>
                    <Status tone={notification.tone}>
                      {notification.detail}
                    </Status>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </main>
  );
}
