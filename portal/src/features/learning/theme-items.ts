import type {
  StudentLearningActivity,
  StudentLearningModule,
} from "./student-learning-data";

/** Det deltakeren ser på én rad: et pensumtema, eller en annen aktivitet. */
export type ThemeItem =
  | Readonly<{
      kind: "topic";
      pensum: StudentLearningActivity;
      quiz: StudentLearningActivity;
    }>
  | Readonly<{ kind: "activity"; activity: StudentLearningActivity }>;

export function itemsFor(module: StudentLearningModule): ThemeItem[] {
  const items: ThemeItem[] = [];
  for (const activity of module.activities) {
    // Kontrollspørsmålene vises sammen med pensumet de hører til.
    if (activity.pensumActivityId) continue;
    const quiz = module.activities.find(
      (candidate) => candidate.pensumActivityId === activity.id,
    );
    items.push(
      quiz
        ? { kind: "topic", pensum: activity, quiz }
        : { kind: "activity", activity },
    );
  }
  return items;
}

/** Aktiviteten raden er forankret i: pensumet for et tema. */
export function itemAnchor(item: ThemeItem): StudentLearningActivity {
  return item.kind === "topic" ? item.pensum : item.activity;
}

export function itemDone(item: ThemeItem): boolean {
  return item.kind === "topic" ? item.quiz.completed : item.activity.completed;
}

export function itemLocked(item: ThemeItem): boolean {
  return item.kind === "topic"
    ? item.pensum.access.state === "locked" ||
        item.quiz.access.state === "locked"
    : item.activity.access.state === "locked";
}
