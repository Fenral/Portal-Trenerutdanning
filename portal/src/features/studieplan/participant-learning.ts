import {
  attemptLabel,
  type ActivityAttempt,
} from "@/features/assessment/attempts";
import type { ExamCell } from "@/features/exams/teacher-exams";
import { isPensumType } from "@/features/learning/pensum";
import {
  chosenElectives,
  formatHours,
  mandatoryRequirements,
  requirementState,
  requirementStateLabels,
  totalMinutes,
  type PracticePlan,
} from "@/features/practice/plan-model";

import {
  currentDeadline,
  nearestAttempt,
  pensumProgress,
} from "./requirements";

/**
 * Læringsløpet til én deltaker, slik kurslæreren ser det: de samme kravene og
 * tallene som på deltakerens egen side, og det som mangler i hvert av dem.
 * Oppmøtet regnes ut i skjermbildet, siden det endres mens det føres.
 */

type LearningItem = Readonly<{
  id: string;
  title: string;
  done: boolean;
  /** «Bestått», «Gjenstår», «Ikke levert · Ny frist 15. feb. 2027» … */
  note: string;
  href: string;
}>;

export type LearningSection = Readonly<{
  id: "pensum" | "practice" | "exams";
  title: string;
  done: boolean;
  progress: string;
  /** Andelen som er gjort, 0–100, til stolpen. */
  percentage: number;
  deadline: string | null;
  groups: readonly Readonly<{
    id: string;
    title: string | null;
    items: readonly LearningItem[];
  }>[];
}>;

type Activity = Readonly<{
  id: string;
  title: string;
  kind?: string;
  completed: boolean;
  required: boolean;
}>;

export type ParticipantLearningInput = Readonly<{
  modules: readonly Readonly<{
    id: string;
    title: string;
    activities: readonly Activity[];
  }>[];
  practicePlan: PracticePlan | null;
  exams: readonly (ExamCell & Readonly<{ title: string }>)[];
  /** Trener 2 og 3 har eksamen, også før den er lagt inn på kurset. */
  hasExams: boolean;
  attempts: readonly ActivityAttempt[];
  hrefs: Readonly<{
    pensum: (activityId: string) => string;
    practice: (activityId: string) => string;
    exam: (submissionId: string | null) => string;
  }>;
}>;

function share(done: number, total: number): number {
  return total > 0 ? Math.min(100, Math.round((done / total) * 100)) : 0;
}

function joined(...parts: readonly (string | null | false)[]): string {
  return parts.filter(Boolean).join(" · ");
}

function pensumSection(input: ParticipantLearningInput): LearningSection {
  const groups = input.modules
    .map((module) => ({
      id: module.id,
      title: module.title,
      items: module.activities
        .filter((activity) => isPensumType(activity.kind ?? ""))
        .map((activity) => ({
          id: activity.id,
          title: activity.title,
          done: activity.completed,
          note: activity.completed
            ? "Fullført"
            : activity.required
              ? "Gjenstår"
              : "Valgfri",
          href: input.hrefs.pensum(activity.id),
          required: activity.required,
        })),
    }))
    .filter((group) => group.items.length > 0);
  const required = groups
    .flatMap((group) => group.items)
    .filter((item) => item.required);
  const done = required.filter((item) => item.done).length;
  return {
    id: "pensum",
    title: "Pensum",
    done: required.length > 0 && done === required.length,
    progress: pensumProgress(done, required.length),
    percentage: share(done, required.length),
    deadline: null,
    groups,
  };
}

function practiceSection(input: ParticipantLearningInput): LearningSection {
  const activity = input.modules
    .flatMap((module) => module.activities)
    .find((item) => item.kind === "practice" && item.required);
  const base = { id: "practice", title: "Praksis i klubb" } as const;
  if (!activity) {
    return {
      ...base,
      done: false,
      progress: "Ikke lagt inn",
      percentage: 0,
      deadline: null,
      groups: [],
    };
  }
  const plan = input.practicePlan;
  const attempt =
    input.attempts.find((item) => item.activityId === activity.id) ?? null;
  const href = input.hrefs.practice(activity.id);
  const logged = plan ? totalMinutes(plan) : 0;
  const chosen = plan ? chosenElectives(plan) : [];
  const items: LearningItem[] = plan
    ? [...mandatoryRequirements(plan), ...chosen].map((requirement) => {
        const state = requirementState(requirement);
        return {
          id: requirement.id,
          title: requirement.title,
          done: state === "approved",
          note: requirementStateLabels[state],
          href,
        };
      })
    : [];
  if (plan && chosen.length < plan.electivesRequired) {
    items.push({
      id: "valgfrie",
      title: "Valgfrie krav",
      done: false,
      note: `${chosen.length} av ${plan.electivesRequired} valgt`,
      href,
    });
  }
  items.push({
    id: "rapport",
    title: "Praksisrapport",
    done: activity.completed,
    note: activity.completed
      ? "Godkjent"
      : joined(
          plan?.submissionStatus === "submitted"
            ? "Til godkjenning"
            : plan?.submissionStatus === "revision_required"
              ? "Må utbedres"
              : "Ikke sendt inn",
          attempt !== null && attempt.attempt > 1 && attemptLabel(attempt),
        ),
    href,
  });
  return {
    ...base,
    done: activity.completed,
    progress: plan
      ? `${formatHours(logged)} t av ${formatHours(plan.requiredMinutes)} t`
      : "",
    percentage: activity.completed
      ? 100
      : share(logged, plan?.requiredMinutes ?? 0),
    deadline: currentDeadline(attempt, activity.completed),
    groups: [{ id: "praksis", title: null, items }],
  };
}

function examSection(input: ParticipantLearningInput): LearningSection {
  const attemptFor = (cell: ExamCell) =>
    // DAT tas på en samling og har ingen leveringsfrist.
    cell.registerHere
      ? null
      : (input.attempts.find((item) => item.activityId === cell.activityId) ??
        null);
  const passed = input.exams.filter((exam) => exam.passed).length;
  return {
    id: "exams",
    title: "Eksamener",
    done: input.exams.length > 0 && passed === input.exams.length,
    progress:
      input.exams.length > 0
        ? `${passed} av ${input.exams.length}`
        : "Ikke lagt inn",
    percentage: share(passed, input.exams.length),
    deadline: currentDeadline(
      nearestAttempt(
        input.exams.filter((exam) => !exam.passed).map(attemptFor),
      ),
      false,
    ),
    groups:
      input.exams.length > 0
        ? [
            {
              id: "eksamen",
              title: null,
              items: input.exams.map((exam) => {
                const attempt = attemptFor(exam);
                return {
                  id: exam.activityId,
                  title: exam.title,
                  done: exam.passed,
                  note: joined(
                    exam.label,
                    currentDeadline(attempt, exam.passed),
                    !exam.passed &&
                      attempt !== null &&
                      !attempt.exhausted &&
                      attempt.attempt > 1 &&
                      attemptLabel(attempt),
                  ),
                  href: input.hrefs.exam(exam.submissionId),
                };
              }),
            },
          ]
        : [],
  };
}

export function buildParticipantLearning(
  input: ParticipantLearningInput,
): readonly LearningSection[] {
  return [
    pensumSection(input),
    practiceSection(input),
    ...(input.hasExams || input.exams.length > 0 ? [examSection(input)] : []),
  ];
}
