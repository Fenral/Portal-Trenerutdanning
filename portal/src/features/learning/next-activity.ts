import { getActivityAccess, type ActivityPrerequisite } from "./access";

export type SequencedActivity = Readonly<{
  id: string;
  title: string;
}>;

export function getNextActivity<Activity extends SequencedActivity>(
  activities: readonly Activity[],
  completions: ReadonlySet<string>,
  prerequisites: readonly ActivityPrerequisite[],
  /**
   * Aktiviteter som venter på lærer. Studenten har gjort sin del, så å
   * anbefale dem som neste steg er å be om arbeid som ikke kan utføres.
   */
  awaitingReview: ReadonlySet<string> = new Set(),
): Activity | null {
  return (
    activities.find(
      (activity) =>
        !completions.has(activity.id) &&
        !awaitingReview.has(activity.id) &&
        getActivityAccess(activity.id, completions, prerequisites).state ===
          "open",
    ) ?? null
  );
}
