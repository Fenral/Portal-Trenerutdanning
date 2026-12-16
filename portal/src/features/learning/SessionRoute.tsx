import Link from "next/link";

import { Tick } from "./Tick";
import { activityNote, themeHref } from "./activity-links";
import type {
  CourseScheduleView,
  CourseSessionInfo,
} from "./course-timeline-data";
import { ChevronIcon } from "./icons";
import type {
  StudentLearningModule,
  StudentLearningPathView,
} from "./student-learning-data";
import { itemAnchor, itemDone, itemsFor } from "./theme-items";

import styles from "./SessionRoute.module.css";

/** Løpet har en samlingsrute når minst ett tema er knyttet til en samling. */
export function hasSessionRoute(learningPath: StudentLearningPathView) {
  return learningPath.modules.some(
    (module) => (module.beforeSessionNumber ?? null) !== null,
  );
}

function Group({
  deadlineLabels,
  heading,
  learningPath,
  module,
}: Readonly<{
  deadlineLabels: ReadonlyMap<string, string>;
  heading: string;
  learningPath: StudentLearningPathView;
  module: StudentLearningModule;
}>) {
  const headingId = `rute-${module.id}`;
  // «Arbeidskrav» under overskriften «Arbeidskrav» sier ingenting nytt.
  const subtitle = heading === module.title ? null : module.title;

  return (
    <section aria-labelledby={headingId} className={styles.group}>
      <header className={styles.groupHead}>
        <h3 id={headingId}>
          {heading}
          {subtitle ? <span> · {subtitle}</span> : null}
        </h3>
        <span className={styles.count}>
          {module.completedCount} av {module.totalCount}
        </span>
      </header>
      <ol className={styles.rows}>
        {itemsFor(module).map((item) => {
          const anchor = itemAnchor(item);
          const deadline = deadlineLabels.get(anchor.id);
          const note = item.kind === "activity" ? activityNote(anchor) : null;
          const meta = [note, deadline ? `Frist ${deadline}` : null]
            .filter(Boolean)
            .join(" · ");
          return (
            <li key={anchor.id}>
              <Link
                className={styles.row}
                href={`${themeHref(learningPath.courseRunId, module.id)}#del-${anchor.id}`}
              >
                <Tick done={itemDone(item)} />
                <span className={styles.rowTitle}>{anchor.title}</span>
                {meta ? <span className={styles.rowMeta}>{meta}</span> : null}
                <ChevronIcon className={styles.chevron} />
              </Link>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

function SessionBar({
  number,
  session,
}: Readonly<{ number: number; session: CourseSessionInfo }>) {
  return (
    <div className={styles.session}>
      <span className={styles.sessionNumber} aria-hidden="true">
        {number}
      </span>
      <span className={styles.sessionCopy}>
        <strong>{session.title}</strong>
        <span>
          {[session.dateLabel, session.locationText]
            .filter(Boolean)
            .join(" · ")}
        </span>
      </span>
    </div>
  );
}

/**
 * Læringsløpet ordnet etter samlingene: hva som skal være lest før hver
 * samling, og ved siden av det som kan tas når som helst. Én hake per rad.
 */
export function SessionRoute({
  learningPath,
  schedule,
}: Readonly<{
  learningPath: StudentLearningPathView;
  schedule?: CourseScheduleView | null;
}>) {
  const sessions = (schedule?.sessions ?? []).filter(
    (session) => !session.isYouthDrive,
  );
  const routed = learningPath.modules.filter(
    (module) => (module.beforeSessionNumber ?? null) !== null,
  );
  const anytime = learningPath.modules.filter(
    (module) => (module.beforeSessionNumber ?? null) === null,
  );
  const lastNumber = Math.max(
    sessions.length,
    ...routed.map((module) => module.beforeSessionNumber ?? 0),
  );
  const numbers = Array.from({ length: lastNumber }, (_, index) => index + 1);

  // Fristene finnes allerede i tidslinja, med individuell overstyring.
  const deadlineLabels = new Map<string, string>();
  for (const event of schedule?.timeline.events ?? []) {
    if (event.id.startsWith("deadline-") && event.dateLabel) {
      deadlineLabels.set(event.id.slice("deadline-".length), event.dateLabel);
    }
  }

  return (
    <section aria-labelledby="themes-title" className={styles.route}>
      <h2 className="nivaa-sr-only" id="themes-title">
        Temaer
      </h2>
      <div className={styles.main}>
        {numbers.map((number) => {
          const session = sessions[number - 1] ?? null;
          return (
            <div className={styles.leg} key={number}>
              {routed
                .filter((module) => module.beforeSessionNumber === number)
                .map((module) => (
                  <Group
                    deadlineLabels={deadlineLabels}
                    heading={`Før samling ${number}`}
                    key={module.id}
                    learningPath={learningPath}
                    module={module}
                  />
                ))}
              {session ? (
                <SessionBar number={number} session={session} />
              ) : null}
            </div>
          );
        })}
      </div>
      {anytime.length > 0 ? (
        <div className={styles.side}>
          {anytime.map((module) => (
            <Group
              deadlineLabels={deadlineLabels}
              // Et tema med pensum kan leses når som helst; rene krav
              // (innleveringer, praksis) heter det de heter.
              heading={
                itemsFor(module).some((item) => item.kind === "topic")
                  ? "Når som helst"
                  : module.title
              }
              key={module.id}
              learningPath={learningPath}
              module={module}
            />
          ))}
        </div>
      ) : null}
    </section>
  );
}
