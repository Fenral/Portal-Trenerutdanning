import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";

import type { PracticePlan } from "./plan-model";
import {
  loadCoursePracticeStatus,
  loadSupervisorStatus,
} from "./supervisor-status";
import type { SupervisorStatus } from "./supervisor-link";

const DatabaseId = z
  .string()
  .trim()
  .regex(/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i);

const RequirementStatus = z.enum([
  "submitted",
  "approved",
  "revision_required",
]);

const PracticePlanSchema = z.object({
  activityId: DatabaseId,
  activityTitle: z.string(),
  enrollmentId: DatabaseId,
  courseRunId: DatabaseId,
  studentName: z.string().nullable(),
  requiredMinutes: z.number().int().positive(),
  electivesRequired: z.number().int().nonnegative(),
  deadlineOn: z.string().nullable(),
  nextReviewOn: z.string().nullable(),
  targetGroups: z.array(z.string()),
  submissionStatus: z
    .enum([
      "submitted",
      "approved_manual",
      "approved_auto",
      "revision_required",
    ])
    .nullable(),
  supervisor: z
    .object({
      fullName: z.string(),
      roleTitle: z.string().nullable(),
      clubName: z.string().nullable(),
      email: z.string().nullable(),
    })
    .nullable(),
  requirements: z.array(
    z.object({
      id: DatabaseId,
      kind: z.enum(["mandatory", "elective"]),
      title: z.string(),
      description: z.string(),
      minMinutes: z.number().int().positive().nullable(),
      maxPlanningPercent: z.number().int().min(0).max(100),
      chosen: z.boolean(),
      status: RequirementStatus.nullable(),
      statusNote: z.string().nullable(),
      statusAt: z.string().nullable(),
      submittedNote: z.string().nullable(),
      deliveryMinutes: z.number().int().nonnegative(),
      planningMinutes: z.number().int().nonnegative(),
      entryCount: z.number().int().nonnegative(),
    }),
  ),
  entries: z.array(
    z.object({
      id: DatabaseId,
      occurredOn: z.string(),
      minutes: z.number().int().positive(),
      category: z.enum(["delivery", "planning"]),
      theme: z.string(),
      targetGroup: z.string().nullable(),
      requirementId: DatabaseId.nullable(),
      createdAt: z.string(),
      // Valgfrie: databasen kan mangle migrasjonen for planlegging på økta.
      sessionEntryId: DatabaseId.nullable().optional(),
      plan: z.string().nullable().optional(),
      evaluation: z.string().nullable().optional(),
    }),
  ),
});

function parsePlan(data: unknown): PracticePlan {
  const parsed = PracticePlanSchema.safeParse(data);
  if (!parsed.success) throw new Error("PRACTICE_PLAN_PAYLOAD_INVALID");
  return parsed.data;
}

export async function loadPracticePlan(
  client: SupabaseClient,
  activityId: string,
): Promise<PracticePlan> {
  const id = DatabaseId.parse(activityId);
  const { data, error } = await client.rpc("get_practice_plan", {
    target_activity_id: id,
  });
  if (error) throw new Error(`PRACTICE_PLAN_LOAD_FAILED:${error.message}`);
  return parsePlan(data);
}

export async function loadPracticePlanForStaff(
  client: SupabaseClient,
  enrollmentId: string,
  activityId: string,
): Promise<PracticePlan> {
  const { data, error } = await client.rpc("get_practice_plan_for_staff", {
    target_enrollment_id: DatabaseId.parse(enrollmentId),
    target_activity_id: DatabaseId.parse(activityId),
  });
  if (error) throw new Error(`PRACTICE_PLAN_LOAD_FAILED:${error.message}`);
  return parsePlan(data);
}

const SessionInputSchema = z.object({
  enrollmentId: DatabaseId,
  activityId: DatabaseId,
  occurredOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  minutes: z
    .number()
    .int()
    .positive()
    .max(24 * 60),
  category: z.enum(["delivery", "planning"]),
  theme: z.string().trim().min(2).max(2000),
  targetGroup: z.string().trim().min(2).max(80),
  requirementId: DatabaseId.nullable(),
  idempotencyKey: DatabaseId,
});

export type PracticeSessionInput = z.infer<typeof SessionInputSchema>;

export async function logPracticeSession(
  client: SupabaseClient,
  input: PracticeSessionInput,
): Promise<string | null> {
  const parsed = SessionInputSchema.safeParse(input);
  if (!parsed.success) throw new Error("PRACTICE_SESSION_INVALID");
  const value = parsed.data;
  const { data, error } = await client.rpc("log_practice_session", {
    target_enrollment_id: value.enrollmentId,
    target_activity_id: value.activityId,
    target_occurred_on: value.occurredOn,
    target_minutes: value.minutes,
    target_category: value.category,
    target_theme: value.theme,
    target_group: value.targetGroup,
    target_requirement_id: value.requirementId,
    target_idempotency_key: value.idempotencyKey,
  });
  if (error) throw new Error(`PRACTICE_SESSION_FAILED:${error.message}`);
  return (
    z.object({ entryId: DatabaseId }).safeParse(data).data?.entryId ?? null
  );
}

const ReflectionInputSchema = z.object({
  entryId: DatabaseId,
  plan: z.string().trim().max(4000),
  evaluation: z.string().trim().max(4000),
  planningMinutes: z
    .number()
    .int()
    .min(0)
    .max(24 * 60),
  idempotencyKey: DatabaseId.nullable(),
});

export type PracticeReflectionInput = z.infer<typeof ReflectionInputSchema>;

/** Plan, evaluering og tid til planlegging for én økt. */
export async function savePracticeSessionReflection(
  client: SupabaseClient,
  input: PracticeReflectionInput,
): Promise<void> {
  const parsed = ReflectionInputSchema.safeParse(input);
  if (!parsed.success) throw new Error("PRACTICE_REFLECTION_INVALID");
  const value = parsed.data;
  const { error } = await client.rpc("save_practice_session_reflection", {
    target_entry_id: value.entryId,
    target_plan: value.plan,
    target_evaluation: value.evaluation,
    target_planning_minutes: value.planningMinutes,
    target_idempotency_key: value.idempotencyKey,
  });
  if (error) throw new Error(`PRACTICE_REFLECTION_FAILED:${error.message}`);
}

const RequirementRef = z.object({
  enrollmentId: DatabaseId,
  activityId: DatabaseId,
  requirementId: DatabaseId,
});

export async function choosePracticeElective(
  client: SupabaseClient,
  input: z.infer<typeof RequirementRef> & Readonly<{ chosen: boolean }>,
): Promise<void> {
  const ref = RequirementRef.parse(input);
  const { error } = await client.rpc("choose_practice_elective", {
    target_enrollment_id: ref.enrollmentId,
    target_activity_id: ref.activityId,
    target_requirement_id: ref.requirementId,
    target_chosen: input.chosen,
  });
  if (error) throw new Error(`PRACTICE_CHOICE_FAILED:${error.message}`);
}

export async function submitPracticeRequirement(
  client: SupabaseClient,
  input: z.infer<typeof RequirementRef> & Readonly<{ note: string }>,
): Promise<void> {
  const ref = RequirementRef.parse(input);
  const { error } = await client.rpc("submit_practice_requirement", {
    target_enrollment_id: ref.enrollmentId,
    target_activity_id: ref.activityId,
    target_requirement_id: ref.requirementId,
    target_note: input.note.slice(0, 4000),
  });
  if (error)
    throw new Error(`PRACTICE_REQUIREMENT_SUBMIT_FAILED:${error.message}`);
}

export type PracticeRosterItem = Readonly<{
  enrollmentId: string;
  activityId: string;
  plan: PracticePlan;
  status: SupervisorStatus;
}>;

/** Praksisen på kurset, eller null når kurset ikke har noen. */
async function coursePracticeActivity(
  client: SupabaseClient,
  runId: string,
): Promise<string | null> {
  const paths = await client
    .from("learning_paths")
    .select("id")
    .eq("course_run_id", runId);
  if (paths.error)
    throw new Error(`PRACTICE_ROSTER_FAILED:${paths.error.message}`);
  const pathIds = (paths.data ?? []).map((row) => row.id as string);
  if (pathIds.length === 0) return null;

  const activities = await client
    .from("activities")
    .select("id")
    .in("learning_path_id", pathIds);
  if (activities.error) {
    throw new Error(`PRACTICE_ROSTER_FAILED:${activities.error.message}`);
  }
  const activityIds = (activities.data ?? []).map((row) => row.id as string);
  if (activityIds.length === 0) return null;

  const definitions = await client
    .from("practice_definitions")
    .select("activity_id")
    .in("activity_id", activityIds)
    .limit(1);
  if (definitions.error) {
    throw new Error(`PRACTICE_ROSTER_FAILED:${definitions.error.message}`);
  }
  return (definitions.data?.[0]?.activity_id as string | undefined) ?? null;
}

/** Én deltaker på kurset, eller null når hen ikke går der. */
export async function loadPracticeRosterItem(
  client: SupabaseClient,
  courseRunId: string,
  enrollmentId: string,
): Promise<PracticeRosterItem | null> {
  const run = DatabaseId.safeParse(courseRunId);
  const enrollment = DatabaseId.safeParse(enrollmentId);
  if (!run.success || !enrollment.success) return null;
  const activityId = await coursePracticeActivity(client, run.data);
  if (!activityId) return null;
  try {
    const plan = await loadPracticePlanForStaff(
      client,
      enrollment.data,
      activityId,
    );
    if (plan.courseRunId !== run.data) return null;
    const status = await loadSupervisorStatus(client, {
      enrollmentId: enrollment.data,
      activityId,
    });
    return { enrollmentId: enrollment.data, activityId, plan, status };
  } catch {
    return null;
  }
}

/**
 * Alle deltakerne på kursgjennomføringen med praksis i klubb, med planen
 * deres. Brukes til kurslærerens oversikt, slik at praksisrapporten kan åpnes
 * også før noe er sendt inn.
 */
export async function loadPracticeRoster(
  client: SupabaseClient,
  courseRunId: string,
): Promise<readonly PracticeRosterItem[]> {
  const runId = DatabaseId.parse(courseRunId);
  const activityId = await coursePracticeActivity(client, runId);
  if (!activityId) return [];

  const enrollments = await client
    .from("enrollments")
    .select("id")
    .eq("course_run_id", runId)
    .neq("status", "withdrawn");
  if (enrollments.error) {
    throw new Error(`PRACTICE_ROSTER_FAILED:${enrollments.error.message}`);
  }

  const statuses = await loadCoursePracticeStatus(client, runId);

  const items = await Promise.all(
    (enrollments.data ?? []).map(async (row) => {
      const status = statuses.get(row.id as string);
      if (!status) return null;
      try {
        const plan = await loadPracticePlanForStaff(
          client,
          row.id as string,
          activityId,
        );
        return { enrollmentId: row.id as string, activityId, plan, status };
      } catch {
        // En plan som ikke kan leses (for eksempel uten krav) hoppes over.
        return null;
      }
    }),
  );
  return items
    .filter((item): item is PracticeRosterItem => item !== null)
    .sort((a, b) =>
      (a.plan.studentName ?? "").localeCompare(b.plan.studentName ?? "", "nb"),
    );
}
