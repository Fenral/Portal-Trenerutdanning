import Link from "next/link";

import { PensumLink } from "./PensumLink";
import { Tick } from "./Tick";
import {
  activityHref,
  activityNote,
  lockReason,
  moduleDone,
  opensExternally,
  practiceHref,
  practiceTickAnchor,
  themeHref,
} from "./activity-links";
import { BackIcon, ChevronIcon, ExternalIcon } from "./icons";
import type {
  StudentLearningActivity,
  StudentLearningModule,
  PracticeRequirementTick,
  StudentLearningPathView,
} from "./student-learning-data";
import { itemDone, itemLocked, itemsFor } from "./theme-items";

import styles from "./ThemeView.module.css";

function Objectives({
  activity,
}: Readonly<{ activity: StudentLearningActivity }>) {
  if (activity.learningObjectives.length === 0) return null;

  return (
    <details className={styles.objectives}>
      <summary>
        Læringsmål
        <span className="nivaa-sr-only"> for {activity.title}</span>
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
 * Ett tema i læringsløpet: hva som hører til, med én hake per del. En
 * pensumdel er ferdig når kontrollspørsmålene er bestått, ikke når pensumet
 * er åpnet.
 */
export function ThemeView({
  learningPath,
  module,
}: Readonly<{
  learningPath: StudentLearningPathView;
  module: StudentLearningModule;
}>) {
  const items = itemsFor(module);
  // Den ene sterke knappen går til det første som gjenstår og kan gjøres nå.
  const current = items.find((item) => !itemDone(item) && !itemLocked(item));
  const index = learningPath.modules.findIndex(
    (candidate) => candidate.id === module.id,
  );
  const nextModule = learningPath.modules[index + 1] ?? null;
  const overviewHref = `/student/courses/${learningPath.courseRunId}`;

  return (
    <main className={styles.page} id="main-content" tabIndex={-1}>
      <Link className={styles.back} href={overviewHref}>
        <BackIcon className={styles.backIcon} />
        Alle temaer
      </Link>

      <header className={styles.header}>
        <div>
          <h1>{module.title}</h1>
          {module.description ? <p>{module.description}</p> : null}
        </div>
        <p className={styles.count}>
          {moduleDone(module) ? <Tick done label="" /> : null}
          <span>
            <strong>{module.completedCount}</strong> av {module.totalCount}{" "}
            fullført
          </span>
        </p>
      </header>

      <ol className={styles.items} aria-label={`Innhold i ${module.title}`}>
        {items.map((item) => {
          const done = itemDone(item);
          const isCurrent = item === current;

          if (item.kind === "topic") {
            const { pensum, quiz } = item;
            const note = lockReason(quiz) ?? lockReason(pensum);
            return (
              <li
                className={styles.item}
                id={`del-${pensum.id}`}
                key={pensum.id}
              >
                <Tick done={done} />
                <div className={styles.copy}>
                  <h2>{pensum.title}</h2>
                  {pensum.description ? <p>{pensum.description}</p> : null}
                  {note ? <p className={styles.note}>{note}</p> : null}
                  <Objectives activity={pensum} />
                </div>
                <div className={styles.actions}>
                  {opensExternally(pensum) ? (
                    <PensumLink
                      ariaLabel={`Åpne pensum: ${pensum.title} (åpnes i ny fane)`}
                      className="nivaa-button nivaa-button--quiet"
                      href={activityHref(learningPath, pensum)}
                    >
                      Åpne pensum
                      <ExternalIcon className={styles.buttonIcon} />
                    </PensumLink>
                  ) : null}
                  <Link
                    aria-label={`${done ? "Se resultat" : "Kontrollspørsmål"}: ${pensum.title}`}
                    className={`nivaa-button ${
                      done
                        ? "nivaa-button--quiet"
                        : isCurrent
                          ? "nivaa-button--primary"
                          : "nivaa-button--secondary"
                    }`}
                    href={activityHref(learningPath, quiz)}
                  >
                    {done ? "Se resultat" : "Kontrollspørsmål"}
                  </Link>
                </div>
              </li>
            );
          }

          const { activity } = item;
          const note = activityNote(activity);
          const external = opensExternally(activity);
          const href = activityHref(learningPath, activity);
          const className = `nivaa-button ${
            done
              ? "nivaa-button--quiet"
              : isCurrent
                ? "nivaa-button--primary"
                : "nivaa-button--secondary"
          }`;
          return (
            <li
              className={styles.item}
              id={`del-${activity.id}`}
              key={activity.id}
            >
              <Tick done={done} />
              <div className={styles.copy}>
                <h2>{activity.title}</h2>
                {activity.description ? <p>{activity.description}</p> : null}
                {note || !activity.required ? (
                  <p className={styles.note}>
                    {[note, activity.required ? null : "Valgfri"]
                      .filter(Boolean)
                      .join(" · ")}
                  </p>
                ) : null}
                <Objectives activity={activity} />
                {activity.practiceRequirements?.length ? (
                  <PracticeTicks
                    courseRunId={learningPath.courseRunId}
                    electives={activity.practiceElectives}
                    ticks={activity.practiceRequirements}
                  />
                ) : null}
              </div>
              <div className={styles.actions}>
                {external ? (
                  <PensumLink
                    ariaLabel={`Åpne: ${activity.title} (åpnes i ny fane)`}
                    className={className}
                    href={href}
                  >
                    Åpne
                    <ExternalIcon className={styles.buttonIcon} />
                  </PensumLink>
                ) : (
                  <Link
                    aria-label={`${done ? "Se" : "Åpne"}: ${activity.title}`}
                    className={className}
                    href={href}
                  >
                    {done ? "Se" : "Åpne"}
                  </Link>
                )}
              </div>
            </li>
          );
        })}
      </ol>

      {nextModule ? (
        <Link
          className={`nivaa-row-button ${styles.nextTheme}`}
          href={themeHref(learningPath.courseRunId, nextModule.id)}
        >
          <span>Neste tema</span>
          <strong>{nextModule.title}</strong>
          <ChevronIcon className={styles.nextIcon} />
        </Link>
      ) : null}
    </main>
  );
}

function PracticeTicks({
  courseRunId,
  electives,
  ticks,
}: Readonly<{
  courseRunId: string;
  electives?: Readonly<{ required: number; available: number }>;
  ticks: readonly PracticeRequirementTick[];
}>) {
  const mandatory = ticks.filter((tick) => tick.kind !== "elective");
  const elective = ticks.filter((tick) => tick.kind === "elective");
  const electivesDone = elective.filter((tick) => tick.done).length;
  const mandatoryDone = mandatory.filter((tick) => tick.done).length;

  const list = (items: readonly PracticeRequirementTick[], label: string) => (
    <ul aria-label={label} className={styles.subTicks}>
      {items.map((tick) => (
        <li key={tick.id}>
          <Tick done={tick.done} />
          <Link
            className="nivaa-row-button"
            href={practiceHref(courseRunId, practiceTickAnchor(tick.id))}
          >
            {tick.title}
          </Link>
          {tick.note ? (
            <span className={styles.subNote}>{tick.note}</span>
          ) : null}
        </li>
      ))}
    </ul>
  );

  return (
    <div className={styles.subGroups}>
      <section className={styles.subGroup} data-kind="mandatory">
        <header>
          <h3>Obligatorisk</h3>
          <span>
            Må gjøres, kan ikke velges bort · {mandatoryDone} av{" "}
            {mandatory.length}
          </span>
        </header>
        {list(mandatory, "Obligatoriske krav")}
      </section>
      {elective.length ? (
        <section className={styles.subGroup} data-kind="elective">
          <header>
            <h3>
              {electives
                ? `Velg minst ${electives.required} av ${electives.available}`
                : "Valgfrie krav"}
            </h3>
            <span>
              Du velger selv hvilke · {electivesDone} av{" "}
              {electives?.required ?? elective.length} godkjent
            </span>
          </header>
          {list(elective, "Valgfrie krav")}
        </section>
      ) : null}
    </div>
  );
}
