export type ProgressActivity = Readonly<{
  id: string;
  required: boolean;
  weight: number;
}>;

export type ProgressSummary = Readonly<{
  completedWeight: number;
  totalWeight: number;
  percentage: number;
}>;

export function calculateProgress(
  activities: readonly ProgressActivity[],
  completed: ReadonlySet<string>,
): ProgressSummary {
  const requiredActivities = activities.filter((activity) => activity.required);
  const totalWeight = requiredActivities.reduce(
    (sum, activity) => sum + activity.weight,
    0,
  );
  const completedWeight = requiredActivities
    .filter((activity) => completed.has(activity.id))
    .reduce((sum, activity) => sum + activity.weight, 0);
  const percentage =
    totalWeight === 0
      ? 0
      : Math.min(100, Math.round((completedWeight / totalWeight) * 100));

  return { completedWeight, totalWeight, percentage };
}

/**
 * ÉN formulering for samlet fremdrift i kurset, overalt (Hjem, Mine kurs,
 * Pensum). Tallene er de samme kravene: `completed_required_count` og
 * `total_required_count` fra enrollment_progress. Delopptellinger (f.eks.
 * pensumaktiviteter) skal ha egne, tydelige ord og ikke låne denne.
 */
export function requirementProgressLabel(done: number, total: number): string {
  return `${done}${requirementProgressRest(total)}`;
}

/** Resten etter tallet, for flater som fremhever tallet: «<b>3</b> av 9 …». */
export function requirementProgressRest(total: number): string {
  return ` av ${total} krav for godkjenning`;
}
