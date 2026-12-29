import type { PensumView } from "@/features/learning/pensum";
import type { StudentLearningPathView } from "@/features/learning/student-learning-data";
import { activityNote, practiceHref } from "@/features/learning/activity-links";
import {
  itemAnchor,
  itemsFor,
  type ThemeItem,
} from "@/features/learning/theme-items";

import type { StudyPlanView } from "./requirements";

/** Det øverste feltet på Læringsløp: ett neste steg, eller at alt er gjort. */
export type NextStep =
  | Readonly<{
      kind: "pensum";
      title: string;
      item: ThemeItem;
      activityId: string;
      moduleId: string;
    }>
  | Readonly<{ kind: "locked"; title: string; text: string }>
  | Readonly<{ kind: "link"; title: string; href: string }>
  /** Resten ligger hos andre: til vurdering, eller en samling fram i tid. */
  | Readonly<{ kind: "waiting" }>;

/** Venter på vurdering eller mentor, så deltakeren har ingenting å gjøre. */
const WAITING = "Til vurdering";

/** Pensum først, så eksamen som kan leveres, så praksis. */
export function nextStep(
  pensum: PensumView,
  learningPath: StudentLearningPathView,
  view: StudyPlanView | null,
): NextStep {
  if (pensum.next) {
    const { id, moduleId } = pensum.next;
    const item = pensum.modules
      .flatMap((module) => itemsFor(module))
      .find(
        (candidate) =>
          itemAnchor(candidate).id === id ||
          (candidate.kind === "topic" && candidate.quiz.id === id),
      ) ?? { kind: "activity" as const, activity: pensum.next };
    return {
      kind: "pensum",
      title: itemAnchor(item).title,
      item,
      activityId: id,
      moduleId,
    };
  }

  const exam = view?.exams.find(
    (candidate) =>
      !candidate.done && candidate.href && candidate.note !== WAITING,
  );
  if (exam?.href) return { kind: "link", title: exam.title, href: exam.href };

  const practice = view?.practice;
  if (practice && !practice.completed && activityNote(practice) !== WAITING) {
    return {
      kind: "link",
      title: "Praksis i klubb",
      href: practiceHref(learningPath.courseRunId),
    };
  }

  const locked = pensum.locked[0];
  if (locked?.access.state === "locked") {
    const missing = locked.access.missing.map((item) => item.title);
    return {
      kind: "locked",
      title: locked.title,
      text:
        missing.length > 0
          ? `Åpnes når du har gjort ${missing.join(", ")}.`
          : "Åpnes når forutsetningene er gjort.",
    };
  }
  return { kind: "waiting" };
}
