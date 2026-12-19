import type { TimelineDeadlineInput } from "./course-timeline";
import { asStudentSubmissionState } from "./submission-state";
import { withCourseScope } from "@/features/courses/my-courses";

/**
 * Minimal form av en aktivitet — bevisst strukturell, slik at både
 * studentflaten og lærerflaten kan bygge løpsoversikten fra samme regel
 * uten å dra med seg hele StudentLearningPathView.
 */
export type RequirementActivity = Readonly<{
  id: string;
  title: string;
  activityType:
    | "lesson"
    | "quiz"
    | "knowledge_test"
    | "assignment"
    | "practice"
    | "attendance";
  completionMode: string;
  required: boolean;
  completed: boolean;
  accessState: "open" | "locked" | "completed";
}>;

/** Aktivitetstyper som utgjør et arbeidskrav i løpet. */
const REQUIREMENT_TYPES: ReadonlySet<RequirementActivity["activityType"]> =
  new Set(["assignment", "practice", "quiz", "knowledge_test"]);

/**
 * Låste krav skal peke på aktivitetssiden, ikke på handlingen. Den siden
 * forklarer hvorfor kravet er låst; å sende studenten rett til et sperret
 * skjema er en blindvei.
 */
function requirementHref(
  activity: RequirementActivity,
  courseRunId: string,
): string {
  const activityPage = `/student/courses/${courseRunId}/activities/${activity.id}`;
  if (activity.accessState === "locked") return activityPage;

  if (activity.completionMode === "quiz_pass") {
    return `/student/quiz/${activity.id}`;
  }

  switch (activity.activityType) {
    case "assignment":
      return withCourseScope(
        `/student/assignments/${activity.id}`,
        courseRunId,
      );
    case "practice":
      return withCourseScope("/student/practice", courseRunId);
    case "quiz":
    case "knowledge_test":
      return `/student/quiz/${activity.id}`;
    default:
      return activityPage;
  }
}

/**
 * Bygger arbeidskravene i løpet. Krav uten frist får `deadline: null` og
 * havner utenfor tidsaksen — vi dikter ikke datoer for å få dem plassert.
 */
export function buildRequirementInputs(
  activities: readonly RequirementActivity[],
  deadlineByActivity: ReadonlyMap<string, string>,
  submissionStateByActivity: ReadonlyMap<string, string>,
  courseRunId: string,
  /** Lærerflaten trenger de samme kravene, men andre lenkemål. */
  hrefFor: (activity: RequirementActivity) => string = (activity) =>
    requirementHref(activity, courseRunId),
): readonly TimelineDeadlineInput[] {
  const inputs: TimelineDeadlineInput[] = [];

  for (const activity of activities) {
    if (!REQUIREMENT_TYPES.has(activity.activityType)) continue;

    const deadline = deadlineByActivity.get(activity.id);
    // Valgfrie krav uten frist er verken en forpliktelse eller en dato —
    // de hører hjemme i modullista, ikke i løpsoversikten.
    if (!activity.required && !deadline) continue;

    const submissionState = submissionStateByActivity.get(activity.id);

    inputs.push({
      activityId: activity.id,
      title: activity.title,
      deadline: deadline ? new Date(deadline) : null,
      completed: activity.completed,
      submissionState: asStudentSubmissionState(submissionState) ?? "none",
      href: hrefFor(activity),
    });
  }

  return inputs;
}
