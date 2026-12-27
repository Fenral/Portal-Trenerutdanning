import type { SupabaseClient } from "@supabase/supabase-js";

import {
  loadEnrollmentAttempts,
  missedDeadline,
} from "@/features/assessment/attempts";

import { classifyPace, type Pace } from "./classify-pace";
import {
  recommendedProgress,
  type PaceMilestone,
} from "./recommended-progress";

export type PaceParticipant = Readonly<{
  enrollmentId: string;
  courseRunId: string;
  progressPercentage: number;
  modules: readonly Readonly<{
    activities: readonly Readonly<{
      id: string;
      completed: boolean;
      required: boolean;
    }>[];
  }>[];
}>;

function assertNoQueryError(error: { message: string } | null): void {
  if (error) throw new Error(`PACE_PLAN_QUERY_FAILED:${error.message}`);
}

export type PaceContext = Readonly<{
  /** Newest plan per course run, only plans that have milestones. */
  planFor: (courseRunId: string) => Readonly<{
    greenLag: number;
    redLag: number;
    milestones: readonly PaceMilestone[];
  }> | null;
  /**
   * Required, not completed activities whose effective deadline has passed,
   * excluding work submitted and awaiting teacher review.
   */
  overdueActivities: (
    participant: PaceParticipant,
  ) => readonly Readonly<{ activityId: string; deadline: string }>[];
}>;

/**
 * Shared loader for the pace plan and the overdue-deadline rule, so the
 * student's pace status and the teacher's follow-up signal read the same
 * deadlines.
 */
export async function loadPaceContext(
  client: SupabaseClient,
  participants: readonly PaceParticipant[],
  now: Date = new Date(),
): Promise<PaceContext> {
  if (participants.length === 0) {
    return { planFor: () => null, overdueActivities: () => [] };
  }

  const plansResult = await client
    .from("pace_plans")
    .select("id,course_run_id,green_lag,red_lag,version")
    .in("course_run_id", [
      ...new Set(participants.map((participant) => participant.courseRunId)),
    ])
    .order("version", { ascending: false });
  assertNoQueryError(plansResult.error);

  const planByCourseRun = new Map<
    string,
    Readonly<{ id: string; green_lag: number; red_lag: number }>
  >();
  for (const plan of plansResult.data ?? []) {
    if (!planByCourseRun.has(plan.course_run_id)) {
      planByCourseRun.set(plan.course_run_id, plan);
    }
  }

  const [milestonesResult, attempts, submittedResult] = await Promise.all([
    planByCourseRun.size === 0
      ? Promise.resolve({ data: [], error: null })
      : client
          .from("pace_milestones")
          .select("plan_id,at,percent")
          .in(
            "plan_id",
            [...planByCourseRun.values()].map((plan) => plan.id),
          ),
    loadEnrollmentAttempts(
      client,
      participants.map((participant) => participant.enrollmentId),
    ),
    client
      .from("assignment_submissions")
      .select("enrollment_id,activity_id")
      .eq("status", "submitted")
      .in(
        "enrollment_id",
        participants.map((participant) => participant.enrollmentId),
      ),
  ]);
  assertNoQueryError(milestonesResult.error);
  assertNoQueryError(submittedResult.error);

  // Work submitted and awaiting teacher review is not the student's neglect.
  const awaitingReview = new Set(
    (
      (submittedResult.data ?? []) as {
        enrollment_id: string;
        activity_id: string;
      }[]
    ).map((row) => `${row.enrollment_id}:${row.activity_id}`),
  );

  const milestonesByPlan = new Map<string, PaceMilestone[]>();
  for (const row of (milestonesResult.data ?? []) as {
    plan_id: string;
    at: string;
    percent: number;
  }[]) {
    const current = milestonesByPlan.get(row.plan_id) ?? [];
    current.push({ at: new Date(row.at), percent: row.percent });
    milestonesByPlan.set(row.plan_id, current);
  }

  return {
    planFor: (courseRunId) => {
      const plan = planByCourseRun.get(courseRunId);
      if (!plan) return null;
      // En plan uten milepæler gir anbefalt progresjon 0 — alle ville blitt
      // «I rute» på et kurs ingen har lagt en plan for ennå. Ingen milepæler =
      // ingen påstand, samme som ingen plan.
      const milestones = milestonesByPlan.get(plan.id) ?? [];
      if (milestones.length === 0) return null;
      return {
        greenLag: plan.green_lag,
        redLag: plan.red_lag,
        milestones,
      };
    },
    overdueActivities: (participant) => {
      const overdue: { activityId: string; deadline: string }[] = [];
      for (const learningModule of participant.modules) {
        for (const activity of learningModule.activities) {
          if (!activity.required || activity.completed) continue;
          if (
            awaitingReview.has(`${participant.enrollmentId}:${activity.id}`)
          ) {
            continue;
          }
          // Praksisfrister vurderes for seg, sammen med timene.
          const attempt = attempts.find(participant.enrollmentId, activity.id);
          const deadline = missedDeadline(attempt, now);
          if (deadline && attempt?.kind === "assignment") {
            overdue.push({ activityId: activity.id, deadline });
          }
        }
      }
      return overdue;
    },
  };
}

/**
 * Classifies each enrollment against the newest pace plan version of its
 * course run. Enrollments in courses without a pace plan are omitted, so the
 * caller can fall back to the plain progress signal.
 */
export async function loadPaceByEnrollment(
  client: SupabaseClient,
  participants: readonly PaceParticipant[],
  now: Date = new Date(),
): Promise<Readonly<Record<string, Pace>>> {
  if (participants.length === 0) return {};
  const context = await loadPaceContext(client, participants, now);

  const pace: Record<string, Pace> = {};
  for (const participant of participants) {
    const plan = context.planFor(participant.courseRunId);
    if (!plan) continue;
    pace[participant.enrollmentId] = classifyPace({
      actual: participant.progressPercentage,
      recommended: recommendedProgress(plan.milestones, now),
      hardDeadlineOverdue: context.overdueActivities(participant).length > 0,
      greenLag: plan.greenLag,
      redLag: plan.redLag,
    });
  }
  return pace;
}
