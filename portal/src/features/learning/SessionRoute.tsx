import Link from "next/link";

import { Tick } from "./Tick";
import { activityNote, moduleDone, themeHref } from "./activity-links";
import type {
  CourseScheduleView,
  CourseSessionInfo,
} from "./course-timeline-data";
import { ChevronIcon } from "./icons";
import { sessionPageHref } from "./session-pages";
import type {
  StudentLearningModule,
  StudentLearningPathView,
} from "./student-learning-data";
import { itemAnchor, itemDone, itemsFor } from "./theme-items";

import styles from "./SessionRoute.module.css";

/** Løpet har en samlingsrute når minst ett tema er knyttet til en samling. */
export function hasSessionRoute(modules: readonly StudentLearningModule[]) {
  return modules.some(
    (module) => (module.beforeSessionNumber ?? null) !== null,
  );
}

function Group({
  deadlineLabels,
  heading,
  learningPath,
  module,
  open,
}: Readonly<{
  deadlineLabels: ReadonlyMap<string, string>;
  heading: string;
  learningPath: StudentLearningPathView;
  module: StudentLearningModule;
  /** Bare temaet du er ved, står åpent. De andre er ett klikk inn. */
  open: boolean;
}>) {
  const headingId = `rute-${module.id}`;
  // En frist skal ses også når temaet er lukket.
  const firstDeadline = itemsFor(module)
    .filter((item) => !itemDone(item))
    .map((item) => deadlineLabels.get(itemAnchor(item).id))
    .find(Boolean);

  return (
    <section aria-labelledby={headingId}>
      <details className={styles.group} open={open}>
        <summary className={styles.groupHead}>
          <h3 id={headingId}>
            {heading}
            <span> · {module.title}</span>
          </h3>
          {firstDeadline ? (
            <span className={styles.headDeadline}>Frist {firstDeadline}</span>
          ) : null}
          <span className={styles.count}>
            {module.completedCount} av {module.totalCount}
          </span>
          <ChevronIcon className={styles.chevron} />
        </summary>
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
      </details>
    </section>
  );
}

function SessionBar({
  courseRunId,
  number,
  session,
}: Readonly<{
  courseRunId: string;
  number: number;
  session: CourseSessionInfo;
}>) {
  return (
    <Link
      className={styles.session}
      href={sessionPageHref(session.id, courseRunId)}
    >
      <span className={styles.sessionNumber} aria-hidden="true">
        {number}
      </span>
      <span className={styles.sessionCopy}>
        <strong>{session.title}</strong>
        <span>{session.dateLabel}</span>
      </span>
      <ChevronIcon className={styles.chevron} />
    </Link>
  );
}

/**
 * Læringsløpet ordnet etter samlingene: hva som skal være lest før hver
 * samling, og ved siden av det som kan tas når som helst. Én hake per rad.
 */
export function SessionRoute({
  learningPath,
  modules,
  schedule,
}: Readonly<{
  learningPath: StudentLearningPathView;
  /** Temaene som skal vises: bare pensum. */
  modules: readonly StudentLearningModule[];
  schedule?: CourseScheduleView | null;
}>) {
  const sessions = (schedule?.sessions ?? []).filter(
    (session) => !session.isYouthDrive,
  );
  const routed = modules.filter(
    (module) => (module.beforeSessionNumber ?? null) !== null,
  );
  const anytime = modules.filter(
    (module) => (module.beforeSessionNumber ?? null) === null,
  );
  const current =
    [...routed]
      .sort(
        (left, right) =>
          (left.beforeSessionNumber ?? 0) - (right.beforeSessionNumber ?? 0),
      )
      .find((module) => !moduleDone(module)) ??
    anytime.find((module) => !moduleDone(module));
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
                    open={module === current}
                  />
                ))}
              {session ? (
                <SessionBar
                  courseRunId={learningPath.courseRunId}
                  number={number}
                  session={session}
                />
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
              heading="Når som helst"
              key={module.id}
              learningPath={learningPath}
              module={module}
              open={module === current}
            />
          ))}
        </div>
      ) : null}
    </section>
  );
}
