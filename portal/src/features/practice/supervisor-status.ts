import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";

import type { SupervisorStatus } from "./supervisor-link";

/**
 * Lesing av praksisens status. Holdt for seg selv, uten e-postkoden i
 * supervisor-data: oversiktene brukes også av klientkomponenter.
 */

const DatabaseId = z
  .string()
  .trim()
  .regex(/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i);

const StatusSchema = z.object({
  activeLink: z
    .object({
      supervisorName: z.string(),
      supervisorEmail: z.string(),
      createdAt: z.string(),
      expiresAt: z.string(),
    })
    .nullable(),
  signoffPending: z.boolean(),
  mentor: z
    .object({
      fullName: z.string(),
      email: z.string().nullable(),
      clubName: z.string().nullable(),
      addedByStudent: z.boolean(),
    })
    .nullable(),
  decision: z
    .object({
      approved: z.boolean(),
      byMentor: z.boolean(),
      name: z.string().nullable(),
      comment: z.string().nullable(),
      decidedAt: z.string(),
    })
    .nullable(),
});

/** Mentoren, om praksisen ligger hos hen, og det siste svaret. */
export async function loadSupervisorStatus(
  client: SupabaseClient,
  ref: Readonly<{ enrollmentId: string; activityId: string }>,
): Promise<SupervisorStatus> {
  const { data, error } = await client.rpc("get_practice_supervisor_status", {
    target_enrollment_id: DatabaseId.parse(ref.enrollmentId),
    target_activity_id: DatabaseId.parse(ref.activityId),
  });
  if (error) throw new Error(`PRACTICE_STATUS_LOAD_FAILED:${error.message}`);
  return StatusSchema.parse(data);
}

/** Samme status for alle på kurset, per påmelding. */
export async function loadCoursePracticeStatus(
  client: SupabaseClient,
  courseRunId: string,
): Promise<ReadonlyMap<string, SupervisorStatus>> {
  const { data, error } = await client.rpc("get_course_practice_status", {
    target_course_run_id: DatabaseId.parse(courseRunId),
  });
  if (error) throw new Error(`PRACTICE_STATUS_LOAD_FAILED:${error.message}`);
  const rows = z
    .array(z.object({ enrollment_id: DatabaseId, status: StatusSchema }))
    .parse(data);
  return new Map(rows.map((row) => [row.enrollment_id, row.status]));
}
