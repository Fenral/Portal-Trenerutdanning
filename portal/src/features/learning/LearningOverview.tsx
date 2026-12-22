import Link from "next/link";
import type { ReactNode } from "react";

import {
  DiplomaCard,
  type DiplomaCardData,
} from "@/features/completion/DiplomaCard";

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
import { pensumView } from "./pensum";
import type { StudyTrackView } from "./study-track";
import type { StudentLearningPathView } from "./student-learning-data";

import styles from "./LearningOverview.module.css";

/**
 * Pensum: kurset, neste pensum og temaene. Bare pensum ligger her; praksis,
 * eksamen og oppmøte har egne sider, og alle kravene står på Studieplan.
 * Hvert tema har én hake og åpnes på en egen side med innholdet sitt.
 */
export function LearningOverview({
  updates,
  diploma,
  learningPath,
  schedule,
  track,
}: Readonly<{
  diploma?: DiplomaCardData | null;
  learningPath: StudentLearningPathView;
  schedule?: CourseScheduleView | null;
  track?: StudyTrackView | null;
  /**
   * Varsellista. Den ligger INNE i <main> og etter <h1>: som søsken før
   * hovedinnholdet hoppet hoppelenka over hele lista, og «Varsler» ble sidens
   * første overskrift — en <h2> før <h1>.
   */
  updates?: ReactNode;
}>) {
  const pensum = pensumView(learningPath);
  const nextActivity = pensum.next;
  // Uten dette ville «ingen neste» blitt lest som «alt er fullført» også når
  // resten av pensumet er låst.
  const locked = pensum.locked[0] ?? null;
  const missingTitles =
    locked?.access.state === "locked"
      ? locked.access.missing.map((missing) => missing.title)
      : [];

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
            <strong>{pensum.completedCount}</strong> av {pensum.totalCount}{" "}
            fullført
          </span>
          <div
            aria-label="Fremdrift i pensum"
            aria-valuemax={100}
            aria-valuemin={0}
            aria-valuenow={pensum.percentage}
            aria-valuetext={`${pensum.percentage} prosent fullført`}
            className="nivaa-progress__track"
            role="progressbar"
          >
            <span style={{ width: `${pensum.percentage}%` }} />
          </div>
        </div>
      </header>

      {updates}

      {track ? (
        <section
          aria-labelledby="home-track-title"
          className={styles.trackCard}
        >
          <header className={styles.trackHead}>
            <h2 id="home-track-title">Studieløpet</h2>
            <Link className="nivaa-row-button" href="/student/studielop">
              Hele løpet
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
                  Les
                  <span className="nivaa-sr-only">
                    {" "}
                    pensum (åpnes i ny fane)
                  </span>
                  <ExternalIcon className={styles.buttonIcon} />
                </PensumLink>
                <Link
                  aria-label={`Kontrollspørsmål: ${nextPensum.title}`}
                  className="nivaa-button nivaa-button--primary"
                  href={activityHref(learningPath, nextActivity)}
                >
                  Spørsmål
                </Link>
              </>
            ) : opensExternally(nextActivity) ? (
              <PensumLink
                className="nivaa-button nivaa-button--primary"
                href={activityHref(learningPath, nextActivity)}
              >
                Les
                <span className="nivaa-sr-only"> pensum (åpnes i ny fane)</span>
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
      ) : pensum.totalCount > 0 ? (
        <section className={styles.next} aria-labelledby="done-title">
          <div className={styles.nextCopy}>
            {locked ? (
              <>
                <h2 id="done-title">Låst</h2>
                <p>
                  {missingTitles.length > 0
                    ? `${locked.title} åpnes når du har gjort ${missingTitles.join(", ")}.`
                    : `${locked.title} åpnes når forutsetningene er gjort.`}
                </p>
              </>
            ) : (
              <h2 id="done-title">Alt pensum er fullført</h2>
            )}
          </div>
        </section>
      ) : null}

      {/* Løp der temaene er knyttet til samlinger vises som en rute fram til
          hver samling; andre løp som en ren temaliste. */}
      {hasSessionRoute(pensum.modules) ? (
        <SessionRoute
          learningPath={learningPath}
          modules={pensum.modules}
          schedule={schedule}
        />
      ) : (
        <section className={styles.themes} aria-labelledby="themes-title">
          <h2 id="themes-title">Temaer</h2>
          <ol className={styles.themeList}>
            {pensum.modules.map((module) => {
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
