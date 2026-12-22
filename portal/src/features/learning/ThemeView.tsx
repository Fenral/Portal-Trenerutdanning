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
import { withCourseScope } from "@/features/courses/my-courses";
import { pensumModule, pensumView } from "./pensum";
import { BackIcon, ChevronIcon, ExternalIcon } from "./icons";
import type {
  StudentLearningActivity,
  StudentLearningModule,
  PracticeRequirementTick,
  StudentLearningPathView,
} from "./student-learning-data";
import { itemDone, itemLocked, itemsFor } from "./theme-items";

import styles from "./ThemeView.module.css";

/** Beskrivelse og læringsmål: ett klikk inn, så lista bare viser titlene. */
function About({ activity }: Readonly<{ activity: StudentLearningActivity }>) {
  if (!activity.description && activity.learningObjectives.length === 0) {
    return null;
  }

  return (
    <details className={styles.objectives}>
      <summary>
        Om<span className="nivaa-sr-only"> {activity.title}</span>
      </summary>
      {activity.description ? <p>{activity.description}</p> : null}
      {activity.learningObjectives.length > 0 ? (
        <ul aria-label="Læringsmål">
          {activity.learningObjectives.map((objective) => (
            <li key={objective}>{objective}</li>
          ))}
        </ul>
      ) : null}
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
  // Et tema med pensum viser bare pensumet. Rene krav (praksis, eksamen) er
  // ikke pensum, så derfra går veien tilbake til Studieplan.
  const pensum = pensumModule(module);
  const theme = pensum ?? module;
  const items = itemsFor(theme);
  // Den ene sterke knappen går til det første som gjenstår og kan gjøres nå.
  const current = items.find((item) => !itemDone(item) && !itemLocked(item));
  const pensumModules = pensumView(learningPath).modules;
  const index = pensumModules.findIndex(
    (candidate) => candidate.id === theme.id,
  );
  const nextModule = pensum ? (pensumModules[index + 1] ?? null) : null;
  const back = pensum
    ? { href: `/student/courses/${learningPath.courseRunId}`, label: "Pensum" }
    : {
        href: withCourseScope("/student/studieplan", learningPath.courseRunId),
        label: "Studieplan",
      };

  return (
    <main className={styles.page} id="main-content" tabIndex={-1}>
      <Link className={styles.back} href={back.href}>
        <BackIcon className={styles.backIcon} />
        {back.label}
      </Link>

      <header className={styles.header}>
        <div>
          <h1>{theme.title}</h1>
        </div>
        <p className={styles.count}>
          {moduleDone(theme) ? <Tick done label="" /> : null}
          <span>
            <strong>{theme.completedCount}</strong> av {theme.totalCount}
          </span>
        </p>
      </header>

      <ol className={styles.items} aria-label={`Innhold i ${theme.title}`}>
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

                  {note ? <p className={styles.note}>{note}</p> : null}
                  <About activity={pensum} />
                </div>
                <div className={styles.actions}>
                  {opensExternally(pensum) ? (
                    <PensumLink
                      ariaLabel={`Åpne pensum: ${pensum.title} (åpnes i ny fane)`}
                      className="nivaa-button nivaa-button--quiet"
                      href={activityHref(learningPath, pensum)}
                    >
                      Les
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
                    {done ? "Resultat" : "Spørsmål"}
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

                {note || !activity.required ? (
                  <p className={styles.note}>
                    {[note, activity.required ? null : "Valgfri"]
                      .filter(Boolean)
                      .join(" · ")}
                  </p>
                ) : null}
                <About activity={activity} />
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
            {mandatoryDone} av {mandatory.length}
          </span>
        </header>
        {list(mandatory, "Obligatoriske krav")}
      </section>
      {elective.length ? (
        <section className={styles.subGroup} data-kind="elective">
          <header>
            <h3>{electives ? `Velg ${electives.required}` : "Valgfrie"}</h3>
            <span>
              {electivesDone} av {electives?.required ?? elective.length}
            </span>
          </header>
          {list(elective, "Valgfrie krav")}
        </section>
      ) : null}
    </div>
  );
}
