import type {
  StudentLearningActivity,
  StudentLearningModule,
  StudentLearningPathView,
} from "./student-learning-data";
import { submissionOutcome } from "./submission-state";

/**
 * Pensum er stoffet som skal leses, og spørsmålene til det. Praksis,
 * innleveringer (eksamen) og oppmøte er andre krav med egne sider.
 */
const PENSUM_TYPES: ReadonlySet<string> = new Set([
  "lesson",
  "quiz",
  "knowledge_test",
] satisfies StudentLearningActivity["activityType"][]);

export function isPensumType(activityType: string): boolean {
  return PENSUM_TYPES.has(activityType);
}

/** Temaet med bare pensumet i, eller null når det ikke har noe pensum. */
export function pensumModule(
  module: StudentLearningModule,
): StudentLearningModule | null {
  const activities = module.activities.filter((activity) =>
    isPensumType(activity.activityType),
  );
  if (activities.length === 0) return null;
  if (activities.length === module.activities.length) return module;
  const required = activities.filter((activity) => activity.required);
  return {
    ...module,
    activities,
    completedCount: required.filter((activity) => activity.completed).length,
    totalCount: required.length,
  };
}

export type PensumView = Readonly<{
  modules: readonly StudentLearningModule[];
  completedCount: number;
  totalCount: number;
  percentage: number;
  /** Første obligatoriske pensum som gjenstår og kan gjøres nå. */
  next: StudentLearningActivity | null;
  /** Obligatorisk pensum som gjenstår, men er låst. */
  locked: readonly StudentLearningActivity[];
}>;

/** Læringsløpet uten praksis, innleveringer og oppmøte. */
export function pensumView(learningPath: StudentLearningPathView): PensumView {
  const modules = learningPath.modules.flatMap(
    (module) => pensumModule(module) ?? [],
  );
  const required = modules
    .flatMap((module) => module.activities)
    .filter((activity) => activity.required);
  const remaining = required.filter(
    (activity) =>
      submissionOutcome(activity.completed, activity.submissionState) === null,
  );
  const completedCount = required.filter(
    (activity) => activity.completed,
  ).length;

  return {
    modules,
    completedCount,
    totalCount: required.length,
    percentage:
      required.length === 0
        ? 0
        : Math.round((completedCount / required.length) * 100),
    next:
      remaining.find((activity) => activity.access.state === "open") ?? null,
    locked: remaining.filter((activity) => activity.access.state === "locked"),
  };
}
