import Link from "next/link";

import { ModulePath } from "./ModulePath";
import { PensumLink } from "./PensumLink";
import { Tick } from "./Tick";
import {
  activityHref,
  activityNote,
  lockReason,
  moduleDone,
  opensExternally,
} from "./activity-links";
import { ChevronIcon, ExternalIcon } from "./icons";
import { pensumChapters } from "./pensum-chapters";
import type {
  StudentLearningModule,
  StudentLearningPathView,
} from "./student-learning-data";
import {
  itemAnchor,
  itemDone,
  itemLocked,
  itemsFor,
  type ThemeItem,
} from "./theme-items";

import styles from "./PensumThemes.module.css";

/** «Les» og «Spørsmål», eller én knapp når modulen ligger i portalen. */
export function ModuleButtons({
  item,
  learningPath,
  primary,
}: Readonly<{
  item: ThemeItem;
  learningPath: StudentLearningPathView;
  /** Neste steg har den ene sterke knappen. */
  primary: boolean;
}>) {
  const done = itemDone(item);
  const strong = `nivaa-button ${
    primary ? "nivaa-button--primary" : "nivaa-button--secondary"
  }`;
  const { title } = itemAnchor(item);

  if (item.kind === "topic") {
    return (
      <>
        {opensExternally(item.pensum) ? (
          <PensumLink
            ariaLabel={`Les pensum: ${title} (åpnes i ny fane)`}
            className="nivaa-button nivaa-button--secondary"
            href={activityHref(learningPath, item.pensum)}
          >
            Les
          </PensumLink>
        ) : null}
        <Link
          aria-label={`${done ? "Resultat" : "Spørsmål"}: ${title}`}
          className={strong}
          href={activityHref(learningPath, item.quiz)}
        >
          {done ? "Resultat" : "Spørsmål"}
        </Link>
      </>
    );
  }

  const { activity } = item;
  const href = activityHref(learningPath, activity);
  if (opensExternally(activity)) {
    return (
      <PensumLink
        ariaLabel={`Les pensum: ${title} (åpnes i ny fane)`}
        className={strong}
        href={href}
      >
        Les
      </PensumLink>
    );
  }
  const label = itemLocked(item) ? "Åpne" : done ? "Se igjen" : "Start";
  return (
    <Link aria-label={`${label}: ${title}`} className={strong} href={href}>
      {label}
    </Link>
  );
}

/** For pensum med spørsmål er det spørsmålene som er kravet, ikke lesingen. */
function isOptional(item: ThemeItem): boolean {
  return item.kind === "topic" ? !item.quiz.required : !item.activity.required;
}

function noteFor(item: ThemeItem): string | null {
  return item.kind === "topic"
    ? (lockReason(item.quiz) ?? lockReason(item.pensum))
    : activityNote(item.activity);
}

function ModulePane({
  deadline,
  item,
  learningPath,
  primary,
}: Readonly<{
  deadline: string | null;
  item: ThemeItem;
  learningPath: StudentLearningPathView;
  primary: boolean;
}>) {
  const anchor = itemAnchor(item);
  const chapters = opensExternally(anchor)
    ? pensumChapters(anchor.externalUrl)
    : [];
  const meta = [
    noteFor(item),
    isOptional(item) ? "Valgfri" : null,
    deadline && !itemDone(item) ? `Frist ${deadline}` : null,
  ].filter(Boolean);

  return (
    <div className={styles.pane}>
      <h3>{anchor.title}</h3>
      {meta.length > 0 ? (
        <p className={styles.meta}>{meta.join(" · ")}</p>
      ) : null}
      {chapters.length > 0 ? (
        <ol aria-label={`Kapitler i ${anchor.title}`}>
          {chapters.map((chapter) => (
            <li key={chapter.anchor}>
              <PensumLink
                className={styles.chapter}
                href={`${activityHref(learningPath, anchor)}?del=${chapter.anchor}`}
              >
                <span>
                  {chapter.title}
                  <span className="nivaa-sr-only"> (åpnes i ny fane)</span>
                </span>
                <ExternalIcon className={styles.icon} />
              </PensumLink>
            </li>
          ))}
        </ol>
      ) : null}
      <div className={styles.buttons}>
        <ModuleButtons
          item={item}
          learningPath={learningPath}
          primary={primary}
        />
      </div>
    </div>
  );
}

/**
 * Temaene i pensum, som rader inne i Læringsløp. Et tema med flere moduler
 * åpnes til en linje med sirkler; et tema med én modul viser den direkte.
 */
export function PensumThemes({
  deadlines,
  learningPath,
  modules,
  nextId,
  openThemeId,
}: Readonly<{
  /** Frist per aktivitet, med individuell overstyring lagt inn. */
  deadlines: ReadonlyMap<string, string>;
  learningPath: StudentLearningPathView;
  /** Temaene med bare pensumet i. */
  modules: readonly StudentLearningModule[];
  /** Aktiviteten som er neste steg i pensumet. */
  nextId: string | null;
  openThemeId: string | null;
}>) {
  return (
    <ol aria-label="Temaer" className={styles.themes}>
      {modules.map((module) => {
        const done = moduleDone(module);
        const items = itemsFor(module);
        const deadlineFor = (item: ThemeItem) =>
          deadlines.get(itemAnchor(item).id) ??
          (item.kind === "topic" ? deadlines.get(item.quiz.id) : undefined) ??
          null;
        const isNext = (item: ThemeItem) =>
          nextId !== null &&
          (itemAnchor(item).id === nextId ||
            (item.kind === "topic" && item.quiz.id === nextId));
        const firstDeadline = items
          .filter((item) => !itemDone(item))
          .map(deadlineFor)
          .find(Boolean);
        const meta = done
          ? []
          : [
              module.beforeSessionNumber
                ? `Før samling ${module.beforeSessionNumber}`
                : null,
              firstDeadline ? `Frist ${firstDeadline}` : null,
            ].filter(Boolean);
        const panes = items.map((item) => (
          <ModulePane
            deadline={deadlineFor(item)}
            item={item}
            key={itemAnchor(item).id}
            learningPath={learningPath}
            primary={false}
          />
        ));

        return (
          <li id={`tema-${module.id}`} key={module.id}>
            <details
              name="tema"
              open={module.id === openThemeId}
              suppressHydrationWarning
            >
              <summary className={styles.theme}>
                <Tick done={done} />
                <span className={styles.themeName}>
                  {module.title}
                  {meta.length > 0 ? <small>{meta.join(" · ")}</small> : null}
                </span>
                <span className={styles.count}>
                  {module.completedCount} av {module.totalCount}
                </span>
                <ChevronIcon className={styles.chevron} />
              </summary>
              {items.length > 1 ? (
                <ModulePath
                  label={`Moduler i ${module.title}`}
                  steps={items.map((item, index) => ({
                    id: itemAnchor(item).id,
                    title: itemAnchor(item).title,
                    done: itemDone(item),
                    next: isNext(item),
                    note: itemLocked(item)
                      ? "Låst"
                      : isOptional(item)
                        ? "Valgfri"
                        : null,
                    pane: panes[index],
                  }))}
                />
              ) : (
                panes
              )}
            </details>
          </li>
        );
      })}
    </ol>
  );
}
