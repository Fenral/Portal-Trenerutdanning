import type { SupabaseClient } from "@supabase/supabase-js";

import {
  loadEnrollmentAttempts,
  missedDeadline,
} from "@/features/assessment/attempts";
import type { TeacherParticipantListItem } from "@/features/attendance/teacher-data";
import { osloIsoDate } from "@/features/courses/my-courses";
import { recommendedProgress } from "@/features/courses/pace";
import { loadPaceContext } from "@/features/courses/pace/teacher-pace-data";

import {
  followUpSignal,
  overduePracticeDeadlines,
  type FollowUpPractice,
  type FollowUpSignal,
} from "./follow-up";

type PracticeDefinitionRow = Readonly<{
  activity_id: string;
  required_minutes: number;
}>;

type PracticeEntryRow = Readonly<{
  enrollment_id: string;
  activity_id: string;
  minutes: number;
}>;

/**
 * Praksisdata er et tillegg til signalet, ikke en forutsetning: mangler
 * kolonnen eller tabellen i en database som ikke er migrert, faller vi
 * tilbake til signal uten praksisgrunn i stedet for å velte deltakerlista.
 */
async function loadPractice(
  client: SupabaseClient,
  participants: readonly TeacherParticipantListItem[],
): Promise<
  Readonly<{
    definitions: Map<string, PracticeDefinitionRow>;
    minutesByKey: Map<string, number>;
  }>
> {
  const empty = { definitions: new Map(), minutesByKey: new Map() };
  const activityIds = [
    ...new Set(
      participants.flatMap((participant) =>
        participant.modules.flatMap((learningModule) =>
          learningModule.activities
            .filter((activity) => activity.required && !activity.completed)
            .map((activity) => activity.id),
        ),
      ),
    ),
  ];
  if (activityIds.length === 0) return empty;

  const definitionsResult = await client
    .from("practice_definitions")
    .select("activity_id,required_minutes")
    .in("activity_id", activityIds);
  if (definitionsResult.error) return empty;
  const definitions = new Map(
    ((definitionsResult.data ?? []) as PracticeDefinitionRow[]).map((row) => [
      row.activity_id,
      row,
    ]),
  );
  if (definitions.size === 0) return empty;

  const entriesResult = await client
    .from("practice_entries")
    .select("enrollment_id,activity_id,minutes")
    .in(
      "enrollment_id",
      participants.map((participant) => participant.enrollmentId),
    )
    .in("activity_id", [...definitions.keys()]);
  if (entriesResult.error) return empty;

  const minutesByKey = new Map<string, number>();
  for (const row of (entriesResult.data ?? []) as PracticeEntryRow[]) {
    const key = `${row.enrollment_id}:${row.activity_id}`;
    minutesByKey.set(key, (minutesByKey.get(key) ?? 0) + row.minutes);
  }
  return { definitions, minutesByKey };
}

/** Oppfølgingssignal per påmelding for lærerens deltakerliste. */
export async function loadFollowUpByEnrollment(
  client: SupabaseClient,
  participants: readonly TeacherParticipantListItem[],
  now: Date = new Date(),
): Promise<Readonly<Record<string, FollowUpSignal>>> {
  if (participants.length === 0) return {};
  const [context, practice, attempts] = await Promise.all([
    loadPaceContext(client, participants, now),
    loadPractice(client, participants),
    loadEnrollmentAttempts(
      client,
      participants.map((participant) => participant.enrollmentId),
    ),
  ]);

  const medianByRun = cohortMedians(participants);
  const signals: Record<string, FollowUpSignal> = {};
  for (const participant of participants) {
    const titleById = new Map<string, string>();
    const openPractice: FollowUpPractice[] = [];
    for (const learningModule of participant.modules) {
      for (const activity of learningModule.activities) {
        titleById.set(activity.id, activity.title);
        const definition = practice.definitions.get(activity.id);
        if (!definition || !activity.required || activity.completed) continue;
        const attempt = attempts.find(participant.enrollmentId, activity.id);
        const deadline = missedDeadline(attempt, now) ?? attempt?.deadline;
        openPractice.push({
          title: activity.title,
          requiredMinutes: definition.required_minutes,
          loggedMinutes:
            practice.minutesByKey.get(
              `${participant.enrollmentId}:${activity.id}`,
            ) ?? 0,
          deadlineOn: deadline ? osloIsoDate(new Date(deadline)) : null,
        });
      }
    }

    const plan = context.planFor(participant.courseRunId);
    signals[participant.enrollmentId] = followUpSignal({
      attendance: {
        rawRatio: participant.attendanceRawRatio,
        displayPercentage: participant.attendancePercentage,
        recordedSessionCount: participant.attendanceRecordedSessionCount,
      },
      overdueDeadlines: [
        ...context.overdueActivities(participant).map((item) => ({
          title: titleById.get(item.activityId) ?? "Innlevering",
          deadline: item.deadline,
        })),
        ...overduePracticeDeadlines(openPractice, now),
      ],
      practice: openPractice,
      plan: plan
        ? {
            actual: participant.progressPercentage,
            recommended: recommendedProgress(plan.milestones, now),
            redLag: plan.redLag,
            cohortMedian: medianByRun.get(participant.courseRunId) ?? null,
          }
        : null,
      now,
    });
  }
  return signals;
}

/** Median progresjon per kurs; kull under fem deltakere sammenlignes ikke. */
export function cohortMedians(
  participants: readonly Readonly<{
    courseRunId: string;
    progressPercentage: number;
  }>[],
): Map<string, number> {
  const byRun = new Map<string, number[]>();
  for (const participant of participants) {
    const list = byRun.get(participant.courseRunId) ?? [];
    list.push(participant.progressPercentage);
    byRun.set(participant.courseRunId, list);
  }
  const medians = new Map<string, number>();
  for (const [runId, values] of byRun) {
    if (values.length < 5) continue;
    const sorted = [...values].sort((left, right) => left - right);
    const middle = Math.floor(sorted.length / 2);
    medians.set(
      runId,
      sorted.length % 2 === 0
        ? (sorted[middle - 1] + sorted[middle]) / 2
        : sorted[middle],
    );
  }
  return medians;
}
