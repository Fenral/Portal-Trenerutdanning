import Link from "next/link";
import type { ReactNode } from "react";

import {
  DiplomaCard,
  type DiplomaCardData,
} from "@/features/completion/DiplomaCard";
import { clampPercentage } from "@/components/ui/Progress";
import { withCourseScope } from "@/features/courses/my-courses";
import type { RequirementGate } from "@/features/studieplan/requirements";

import { PensumLink } from "./PensumLink";
import { SessionRoute, hasSessionRoute } from "./SessionRoute";
import { StudyTrack } from "./StudyTrack";
import { Tick } from "./Tick";
import {
  activityHref,
  moduleDone,
  opensExternally,
  themeHref,
} from "./activity-links";
import type { CourseScheduleView } from "./course-timeline-data";
import { ChevronIcon, ExternalIcon } from "./icons";
import type { StudyTrackView } from "./study-track";
import type { StudentLearningPathView } from "./student-learning-data";
import { submissionOutcome } from "./submission-state";

import styles from "./LearningOverview.module.css";
import { requirementProgressRest } from "./progress";

/**
 * Forsiden i læringsløpet: kurset, ett neste steg og temaene. Hvert tema har
 * én hake (ferdig eller ikke) og åpnes på en egen side med innholdet sitt.
 */
export function LearningOverview({
  updates,
  diploma,
  learningPath,
  requirements,
  schedule,
  track,
}: Readonly<{
  diploma?: DiplomaCardData | null;
  learningPath: StudentLearningPathView;
  /** Kravene i studieplanen; vises som en stripe øverst i pensumet. */
  requirements?: readonly RequirementGate[] | null;
  schedule?: CourseScheduleView | null;
  track?: StudyTrackView | null;
  /**
   * Varsellista. Den ligger INNE i <main> og etter <h1>: som søsken før
   * hovedinnholdet hoppet hoppelenka over hele lista, og «Varsler» ble sidens
   * første overskrift — en <h2> før <h1>.
   */
  updates?: ReactNode;
}>) {
  const nextActivity = learningPath.nextActivity;
  const totalPercentage = clampPercentage(learningPath.percentage);

  // Uten dette ville «ingen neste aktivitet» blitt lest som «alt er fullført»,
  // også når det eneste som gjenstår ligger til vurdering hos læreren.
  const awaitingReview = learningPath.activities.filter(
    (activity) =>
      activity.required &&
      !activity.completed &&
      activity.submissionState === "submitted",
  );

  // Strøkne arbeidskrav («graded» uten fullføring) er heller ikke ferdige.
  const failedRequired = learningPath.activities.filter(
    (activity) =>
      activity.required &&
      !activity.completed &&
      activity.submissionState === "graded",
  );

  // Et obligatorisk krav kan være LÅST av en ikke-obligatorisk forutsetning.
  // `nextActivity` ser bare obligatoriske kandidater, så det ga null uten at
  // noe var fullført.
  const blockedRequired = learningPath.activities.filter(
    (activity) =>
      activity.required &&
      !activity.completed &&
      submissionOutcome(activity.completed, activity.submissionState) ===
        null &&
      activity.access.state === "locked",
  );
  const blockingTitles = [
    ...new Set(
      blockedRequired.flatMap((activity) =>
        activity.access.state === "locked"
          ? activity.access.missing.map((missing) => missing.title)
          : [],
      ),
    ),
  ];

  // Fristen finnes allerede i tidslinja, med individuell overstyring lagt inn.
  const nextDeadlineLabel = nextActivity
    ? (schedule?.timeline.events.find(
        (event) => event.id === `deadline-${nextActivity.id}`,
      )?.dateLabel ?? null)
    : null;

  // Når neste steg er kontrollspørsmål til et pensumtema, vises temaet: både
  // lenken til pensumet og veien til spørsmålene.
  const nextPensum =
    nextActivity?.pensumActivityId && nextActivity.access.state === "open"
      ? (learningPath.activities.find(
          (activity) => activity.id === nextActivity.pensumActivityId,
        ) ?? null)
      : null;

  return (
    <main className={styles.page} id="main-content" tabIndex={-1}>
      <header className={styles.header}>
        <h1>{learningPath.courseTitle}</h1>
        <div className={styles.total}>
          <span>
            <strong>{learningPath.completedRequiredCount}</strong>
            {requirementProgressRest(learningPath.totalRequiredCount)}
          </span>
          {/* Verdien kommer fra enrollment_progress i databasen. Klamringen
              hindrer at en stale rad gir et fyll som renner over sporet. */}
          <div
            aria-label="Fremdrift mot godkjenning"
            aria-valuemax={100}
            aria-valuemin={0}
            aria-valuenow={totalPercentage}
            aria-valuetext={`${totalPercentage} prosent fullført`}
            className="nivaa-progress__track"
            role="progressbar"
          >
            <span style={{ width: `${totalPercentage}%` }} />
          </div>
        </div>
      </header>

      {updates}

      {requirements && requirements.length > 0 ? (
        <nav aria-label="Krav for godkjenning" className={styles.reqStrip}>
          <span className={styles.reqStripTitle}>
            Krav for godkjenning{" "}
            <strong>
              {requirements.filter((gate) => gate.done).length} av{" "}
              {requirements.length}
            </strong>
          </span>
          <ul>
            {requirements.map((gate) => (
              <li key={gate.id}>
                <Link
                  className="nivaa-row-button"
                  href={gate.href}
                  title={gate.progress}
                >
                  <Tick done={gate.done} />
                  {gate.title}
                </Link>
              </li>
            ))}
          </ul>
          <Link
            className={`nivaa-row-button ${styles.reqStripLink}`}
            href={withCourseScope(
              "/student/studieplan",
              learningPath.courseRunId,
            )}
          >
            Studieplan <span aria-hidden="true">→</span>
          </Link>
        </nav>
      ) : null}

      {track ? (
        <section
          aria-labelledby="home-track-title"
          className={styles.trackCard}
        >
          <header className={styles.trackHead}>
            <h2 id="home-track-title">Studieløpet</h2>
            <Link className="nivaa-row-button" href="/student/studielop">
              Se hele løpet <span aria-hidden="true">→</span>
            </Link>
          </header>
          <StudyTrack headingId="home-track-title" track={track} />
        </section>
      ) : null}

      {diploma ? <DiplomaCard diploma={diploma} /> : null}

      {nextActivity ? (
        <section className={styles.next} aria-labelledby="next-title">
          <div className={styles.nextCopy}>
            <h2 id="next-title">{nextPensum?.title ?? nextActivity.title}</h2>
            <p className={styles.nextMeta}>
              <span>Neste steg</span>
              <Link
                href={themeHref(
                  learningPath.courseRunId,
                  nextActivity.moduleId,
                )}
              >
                {nextActivity.moduleTitle}
              </Link>
              {nextDeadlineLabel ? (
                <span data-deadline="true">Frist {nextDeadlineLabel}</span>
              ) : null}
            </p>
          </div>
          <div className={styles.nextButtons}>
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
                  href={activityHref(learningPath, nextActivity)}
                >
                  Kontrollspørsmål
                </Link>
              </>
            ) : opensExternally(nextActivity) ? (
              <PensumLink
                className="nivaa-button nivaa-button--primary"
                href={activityHref(learningPath, nextActivity)}
              >
                Åpne pensum
                <span className="nivaa-sr-only"> (åpnes i ny fane)</span>
                <ExternalIcon className={styles.buttonIcon} />
              </PensumLink>
            ) : (
              <Link
                aria-label={`Fortsett aktiviteten: ${nextActivity.title}`}
                className="nivaa-button nivaa-button--primary"
                href={activityHref(learningPath, nextActivity)}
              >
                Fortsett
              </Link>
            )}
          </div>
        </section>
      ) : (
        <section className={styles.next} aria-labelledby="done-title">
          <div className={styles.nextCopy}>
            {failedRequired.length > 0 ? (
              <>
                <h2 id="done-title">Et arbeidskrav er vurdert til stryk</h2>
                <p>
                  {failedRequired.length === 1
                    ? `${failedRequired[0].title} er ikke bestått. Kurslæreren må åpne innleveringen igjen før du kan levere på nytt.`
                    : `${failedRequired.length} arbeidskrav er ikke bestått. Kurslæreren må åpne innleveringene igjen før du kan levere på nytt.`}
                </p>
              </>
            ) : awaitingReview.length > 0 ? (
              <>
                <h2 id="done-title">Du har levert alt som venter på deg</h2>
                <p>
                  {awaitingReview.length === 1
                    ? `${awaitingReview[0].title} ligger til vurdering hos kurslæreren. Du får beskjed når den er vurdert.`
                    : `${awaitingReview.length} aktiviteter ligger til vurdering hos kurslæreren. Du får beskjed når de er vurdert.`}
                </p>
              </>
            ) : blockedRequired.length > 0 ? (
              <>
                <h2 id="done-title">Neste arbeidskrav er låst</h2>
                <p>
                  {blockingTitles.length > 0
                    ? `${blockedRequired[0].title} åpnes når du har gjort ${blockingTitles.join(", ")}.`
                    : `${blockedRequired[0].title} åpnes når forutsetningene er gjort.`}
                </p>
              </>
            ) : (
              <h2 id="done-title">
                Alle obligatoriske aktiviteter er fullført
              </h2>
            )}
          </div>
        </section>
      )}

      {/* Løp der temaene er knyttet til samlinger vises som en rute fram til
          hver samling; andre løp som en ren temaliste. */}
      {hasSessionRoute(learningPath) ? (
        <SessionRoute learningPath={learningPath} schedule={schedule} />
      ) : (
        <section className={styles.themes} aria-labelledby="themes-title">
          <h2 id="themes-title">Temaer</h2>
          <ol className={styles.themeList}>
            {learningPath.modules.map((module) => {
              const done = moduleDone(module);
              return (
                <li key={module.id}>
                  <Link
                    className={styles.theme}
                    href={themeHref(learningPath.courseRunId, module.id)}
                  >
                    <Tick done={done} />
                    <span className={styles.themeCopy}>
                      <strong>{module.title}</strong>
                      {module.description ? (
                        <span>{module.description}</span>
                      ) : null}
                    </span>
                    <span className={styles.themeCount}>
                      {module.completedCount} av {module.totalCount}
                    </span>
                    <ChevronIcon className={styles.chevron} />
                  </Link>
                </li>
              );
            })}
          </ol>
        </section>
      )}
    </main>
  );
}
