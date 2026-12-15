import Link from "next/link";
import type { ReactNode } from "react";

import {
  DiplomaCard,
  type DiplomaCardData,
} from "@/features/completion/DiplomaCard";
import { clampPercentage } from "@/components/ui/Progress";

import { PensumLink } from "./PensumLink";
import { StudyTrack } from "./StudyTrack";
import type { CourseScheduleView } from "./course-timeline-data";
import type { StudyTrackView } from "./study-track";
import type {
  StudentLearningActivity,
  StudentLearningPathView,
} from "./student-learning-data";
import { submissionOutcome, type SubmissionOutcome } from "./submission-state";

import styles from "./LearningOverview.module.css";

const activityTypeLabels: Readonly<
  Record<StudentLearningActivity["activityType"], string>
> = {
  lesson: "Pensum",
  quiz: "Quiz",
  knowledge_test: "Kunnskapsprøve",
  assignment: "Innlevering",
  practice: "Praksis",
  attendance: "Oppmøte",
};

type ActivityStatus = Readonly<{
  label: string;
  state:
    "completed" | "locked" | "open" | "pending_review" | "revision" | "failed";
}>;

/** Ordene denne flaten setter på vedtaket fra den delte rangstigen. */
const outcomeStatus: Readonly<Record<SubmissionOutcome, ActivityStatus>> = {
  done: { label: "Fullført", state: "completed" },
  pending_review: { label: "Til vurdering", state: "pending_review" },
  revision_required: { label: "Må utbedres", state: "revision" },
  failed: { label: "Ikke bestått", state: "failed" },
};

function activityStatus(activity: StudentLearningActivity): ActivityStatus {
  // Vedtaket avgjøres av den delte rangstigen, ikke av en kopi her — ellers
  // kan samme innsending vises som «Klar» her og «Ikke bestått» i studieløpet.
  // Den rangeres også før lås: studenten har levert, og «Låst» ville skjult at
  // ballen faktisk ligger hos læreren.
  const outcome = submissionOutcome(
    activity.completed,
    activity.submissionState,
  );
  // Eksternt pensum registreres når det åpnes. «Åpnet» sier det som faktisk
  // er målt; «Fullført» ville lovet mer enn portalen vet.
  if (outcome === "done" && activity.externalUrl) {
    return { label: "Åpnet", state: "completed" };
  }
  if (outcome) return outcomeStatus[outcome];
  if (activity.access.state === "locked") {
    return { label: "Låst", state: "locked" };
  }
  return { label: "Klar", state: "open" };
}

const statusIcons: Readonly<
  Record<ReturnType<typeof activityStatus>["state"], string>
> = {
  completed: "✓",
  pending_review: "◐",
  revision: "↺",
  failed: "!",
  locked: "⌑",
  open: "→",
};

/** Låsegrunnen hører hjemme der låsen vises, ikke bare på aktivitetssiden. */
function lockReason(activity: StudentLearningActivity): string | null {
  if (activity.access.state !== "locked") return null;
  const missing = activity.access.missing.map((item) => item.title);
  if (missing.length === 0) return null;
  return `Fullfør ${missing.join(" og ")} først`;
}

/** Eksternt pensum som deltakeren har tilgang til nå. */
function opensExternally(activity: StudentLearningActivity): boolean {
  return activity.externalUrl !== null && activity.access.state === "open";
}

function activityHref(
  learningPath: StudentLearningPathView,
  activity: StudentLearningActivity,
): string {
  if (opensExternally(activity)) {
    return `/student/courses/${learningPath.courseRunId}/activities/${activity.id}/open`;
  }

  if (
    activity.completionMode === "quiz_pass" &&
    activity.access.state === "open"
  ) {
    return `/student/quiz/${activity.id}`;
  }

  if (
    activity.activityType === "assignment" &&
    activity.access.state === "open"
  ) {
    return `/student/assignments/${activity.id}`;
  }

  if (
    activity.activityType === "practice" &&
    activity.access.state === "open"
  ) {
    return "/student/practice";
  }

  return `/student/courses/${learningPath.courseRunId}/activities/${activity.id}`;
}

function Objectives({
  activity,
}: Readonly<{ activity: StudentLearningActivity }>) {
  if (activity.learningObjectives.length === 0) return null;

  return (
    <details className={styles.objectives}>
      <summary>
        Læringsmål
        <span className="nivaa-sr-only"> for {activity.title}</span> (
        {activity.learningObjectives.length})
      </summary>
      <ul>
        {activity.learningObjectives.map((objective) => (
          <li key={objective}>{objective}</li>
        ))}
      </ul>
    </details>
  );
}

/**
 * Ett pensumtema: lenken til pensumet og kontrollspørsmålene som setter
 * haken. Temaet er ferdig når spørsmålene er bestått, ikke når pensumet er
 * åpnet.
 */
function PensumTopic({
  learningPath,
  pensum,
  quiz,
}: Readonly<{
  learningPath: StudentLearningPathView;
  pensum: StudentLearningActivity;
  quiz: StudentLearningActivity;
}>) {
  const locked =
    pensum.access.state === "locked" || quiz.access.state === "locked";
  const status: ActivityStatus = quiz.completed
    ? { label: "Bestått", state: "completed" }
    : locked
      ? { label: "Låst", state: "locked" }
      : pensum.completed
        ? { label: "Pensum åpnet", state: "open" }
        : { label: "Ikke startet", state: "open" };

  return (
    <li>
      <div className={styles.topic}>
        <span
          aria-hidden="true"
          className={styles.statusIcon}
          data-state={status.state}
        >
          {statusIcons[status.state]}
        </span>
        <span className={styles.activityCopy}>
          <strong>{pensum.title}</strong>
          {pensum.description ? (
            <span className={styles.activityDescription}>
              {pensum.description}
            </span>
          ) : null}
          <small>
            Pensum og kontrollspørsmål
            {lockReason(quiz) ? ` · ${lockReason(quiz)}` : ""}
          </small>
        </span>
        <span className={styles.statusLabel} data-state={status.state}>
          {status.label}
        </span>
        <span className={styles.topicActions}>
          {opensExternally(pensum) ? (
            <PensumLink
              className="nivaa-button nivaa-button--secondary"
              href={activityHref(learningPath, pensum)}
            >
              Åpne pensum
              <span className="nivaa-sr-only">
                : {pensum.title} (åpnes i ny fane)
              </span>{" "}
              <span aria-hidden="true">↗</span>
            </PensumLink>
          ) : null}
          <Link
            className={`nivaa-button ${quiz.completed ? "nivaa-button--quiet" : "nivaa-button--primary"}`}
            href={activityHref(learningPath, quiz)}
          >
            {quiz.completed ? "Se resultat" : "Kontrollspørsmål"}
            <span className="nivaa-sr-only">: {pensum.title}</span>
          </Link>
        </span>
      </div>
      <Objectives activity={pensum} />
    </li>
  );
}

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

  // Strøkne arbeidskrav («graded» uten fullføring) er heller ikke ferdige —
  // uten dette ville tomt «neste steg» blitt lest som «alt er fullført».
  const failedRequired = learningPath.activities.filter(
    (activity) =>
      activity.required &&
      !activity.completed &&
      activity.submissionState === "graded",
  );

  // Et obligatorisk krav kan være LÅST av en ikke-obligatorisk forutsetning.
  // `nextActivity` ser bare obligatoriske kandidater, så det ga null uten at
  // noe var fullført — og flaten leste det som «alt er fullført» rett over en
  // progresjonsmåler på 60 %.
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
  // Å hente den derfra holder kortet og tidslinja på samme dato per definisjon.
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
      <header className={styles.hero}>
        <div>
          <p className={styles.eyebrow}>{learningPath.courseTitle}</p>
          <h1>Fortsett der du slapp</h1>
          <p>
            Se hva som er ferdig, hva som er anbefalt nå, og hvorfor enkelte
            aktiviteter fortsatt er låst.
          </p>
        </div>
        <div className={styles.accessConfirmed}>
          <span aria-hidden="true">✓</span>
          <div>
            <h2>Tilgangen er aktivert</h2>
            <p>Publisert pensum og delte filer er klare.</p>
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
            <Link href="/student/studielop">
              Se hele løpet <span aria-hidden="true">→</span>
            </Link>
          </header>
          <StudyTrack headingId="home-track-title" track={track} />
        </section>
      ) : null}

      {diploma ? <DiplomaCard diploma={diploma} /> : null}

      {nextActivity ? (
        <section className={styles.nextAction} aria-labelledby="next-title">
          <div>
            <p className={styles.eyebrow}>Anbefalt neste steg</p>
            <h2 id="next-title">{nextPensum?.title ?? nextActivity.title}</h2>
            <p>
              {nextPensum?.description ??
                nextActivity.description ??
                `Fortsett med ${nextActivity.moduleTitle.toLocaleLowerCase("nb-NO")}.`}
            </p>
            <div className={styles.nextMeta}>
              <span>{nextActivity.moduleTitle}</span>
              <span>
                {nextPensum
                  ? "Pensum og kontrollspørsmål"
                  : activityTypeLabels[nextActivity.activityType]}
              </span>
              {nextDeadlineLabel ? (
                <span data-deadline="true">Frist {nextDeadlineLabel}</span>
              ) : null}
            </div>
          </div>
          {nextPensum ? (
            <div className={styles.nextButtons}>
              <PensumLink
                className={`nivaa-button ${nextPensum.completed ? "nivaa-button--secondary" : "nivaa-button--primary"}`}
                href={activityHref(learningPath, nextPensum)}
              >
                Åpne pensum
                <span className="nivaa-sr-only"> (åpnes i ny fane)</span>{" "}
                <span aria-hidden="true">↗</span>
              </PensumLink>
              <Link
                className={`nivaa-button ${nextPensum.completed ? "nivaa-button--primary" : "nivaa-button--secondary"}`}
                href={activityHref(learningPath, nextActivity)}
              >
                Ta kontrollspørsmålene <span aria-hidden="true">→</span>
              </Link>
            </div>
          ) : opensExternally(nextActivity) ? (
            <PensumLink
              className="nivaa-button nivaa-button--primary"
              href={activityHref(learningPath, nextActivity)}
            >
              Åpne pensum
              <span className="nivaa-sr-only"> (åpnes i ny fane)</span>{" "}
              <span aria-hidden="true">↗</span>
            </PensumLink>
          ) : (
            <Link
              aria-label={`Fortsett aktiviteten: ${nextActivity.title}`}
              className="nivaa-button nivaa-button--primary"
              href={activityHref(learningPath, nextActivity)}
            >
              Fortsett aktiviteten <span aria-hidden="true">→</span>
            </Link>
          )}
        </section>
      ) : (
        <section className={styles.completedPath} aria-labelledby="done-title">
          <span aria-hidden="true">
            {failedRequired.length > 0
              ? "!"
              : awaitingReview.length > 0
                ? "◐"
                : blockedRequired.length > 0
                  ? "◇"
                  : "✓"}
          </span>
          <div>
            <p className={styles.eyebrow}>Læringsløpet</p>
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

      <section
        className={styles.progressSection}
        aria-labelledby="progress-title"
      >
        <div className={styles.sectionHeading}>
          <div>
            <p className={styles.eyebrow}>Din progresjon</p>
            <h2 id="progress-title">Hele læringsløpet</h2>
          </div>
          <span>Prosent på totalen · brøktall per modul</span>
        </div>

        <div className={styles.progressRail}>
          <div className={styles.totalProgress}>
            {/* Verdien kommer fra enrollment_progress i databasen, ikke fra en
                lokal utregning. Uten klamringen kan en stale eller dobbelttelt
                rad gi aria-valuenow > aria-valuemax og et fyll som renner over
                sporet. Etikettoppsettet her er et annet enn Progress-
                komponentens, så det er klamringen — ikke markupen — som deles. */}
            <strong>{totalPercentage} %</strong>
            <span>Total progresjon</span>
            <div
              aria-label="Total progresjon i læringsløpet"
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

          <nav aria-label="Moduler" className={styles.moduleRail}>
            {learningPath.modules.map((module, index) => (
              <a href={`#module-${module.id}`} key={module.id}>
                <span className={styles.moduleIndex} aria-hidden="true">
                  {String(index + 1).padStart(2, "0")}
                </span>
                <strong>{module.title}</strong>
                <span>
                  {module.completedCount} av {module.totalCount}
                </span>
              </a>
            ))}
          </nav>
        </div>
      </section>

      <section
        className={styles.modules}
        aria-label="Aktiviteter i læringsløpet"
      >
        {learningPath.modules.map((module, moduleIndex) => (
          <article
            className={styles.module}
            id={`module-${module.id}`}
            key={module.id}
          >
            <header className={styles.moduleHeader}>
              <div className={styles.moduleNumber} aria-hidden="true">
                {String(moduleIndex + 1).padStart(2, "0")}
              </div>
              <div>
                <h2>{module.title}</h2>
                {module.description ? <p>{module.description}</p> : null}
              </div>
              <strong>
                {module.completedCount} av {module.totalCount}
              </strong>
            </header>

            <ul className={styles.activityList}>
              {module.activities.map((activity) => {
                // Kontrollspørsmålene vises sammen med pensumet de hører til.
                if (activity.pensumActivityId) return null;

                const quiz = module.activities.find(
                  (candidate) => candidate.pensumActivityId === activity.id,
                );
                if (quiz) {
                  return (
                    <PensumTopic
                      key={activity.id}
                      learningPath={learningPath}
                      pensum={activity}
                      quiz={quiz}
                    />
                  );
                }

                const status = activityStatus(activity);
                const external = opensExternally(activity);
                const row = (
                  <>
                    <span
                      aria-hidden="true"
                      className={styles.statusIcon}
                      data-state={status.state}
                    >
                      {statusIcons[status.state]}
                    </span>
                    <span className={styles.activityCopy}>
                      <strong>{activity.title}</strong>
                      {activity.externalUrl && activity.description ? (
                        <span className={styles.activityDescription}>
                          {activity.description}
                        </span>
                      ) : null}
                      <small>
                        {activityTypeLabels[activity.activityType]}
                        {external ? " · Åpnes i ny fane" : ""}
                        {!activity.required ? " · Valgfri" : ""}
                        {lockReason(activity)
                          ? ` · ${lockReason(activity)}`
                          : ""}
                      </small>
                    </span>
                    <span
                      className={styles.statusLabel}
                      data-state={status.state}
                    >
                      {status.label}
                    </span>
                    <span aria-hidden="true" className={styles.arrow}>
                      {external ? "↗" : "→"}
                    </span>
                  </>
                );

                return (
                  <li key={activity.id}>
                    {/* Ingen aria-label: navnet bygges av den synlige teksten,
                        slik at det aldri kan gå ut av takt med den (2.5.3). */}
                    {external ? (
                      <PensumLink href={activityHref(learningPath, activity)}>
                        {row}
                      </PensumLink>
                    ) : (
                      <Link href={activityHref(learningPath, activity)}>
                        {row}
                      </Link>
                    )}
                    <Objectives activity={activity} />
                  </li>
                );
              })}
            </ul>
          </article>
        ))}
      </section>
    </main>
  );
}
