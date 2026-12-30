import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * Én regel for «fullført» i alle rapporter: deltakeren har diplom eller er
 * satt som fullført, eller oppfyller alle kravene på kurset nå. Diplomet
 * står, også om kravene på kurset endres senere. Uten denne regelen kunne
 * Statistikk, Fullført og mangler og Deltakere gi tre ulike tall.
 */
export function isCompleted(
  input: Readonly<{ meetsAllRequirements: boolean; settled: boolean }>,
): boolean {
  return input.settled || input.meetsAllRequirements;
}

/** Påmeldingene som har diplom eller står som fullført, på de gitte kursene. */
export async function loadSettledEnrollmentIds(
  adminClient: SupabaseClient,
  courseRunIds: readonly string[],
): Promise<ReadonlySet<string>> {
  if (courseRunIds.length === 0) return new Set();
  const [certificates, enrollments] = await Promise.all([
    adminClient
      .from("certificates")
      .select("enrollment_id")
      .in("course_run_id", courseRunIds),
    adminClient
      .from("enrollments")
      .select("id")
      .in("course_run_id", courseRunIds)
      .eq("status", "completed"),
  ]);
  if (certificates.error || enrollments.error) {
    throw new Error("SETTLED_ENROLLMENTS_FAILED");
  }
  return new Set([
    ...certificates.data.map((row) => row.enrollment_id as string),
    ...enrollments.data.map((row) => row.id as string),
  ]);
}
