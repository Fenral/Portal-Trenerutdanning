import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * Trener 2 bygger på Trener 1, og Trener 3 på Trener 2. Mangler deltakeren
 * diplom fra nivået under, varsles administrator, som likevel kan ta opp
 * personen (Sivert 02.01.2027). Varselet stopper aldri noe.
 */
export type PreviousLevel = 1 | 2;

/** Nivået deltakeren skal ha diplom fra, eller null når det ikke kreves noe. */
export function previousLevel(templateCode: string): PreviousLevel | null {
  if (templateCode === "T2") return 1;
  if (templateCode === "T3") return 2;
  return null;
}

export function missingDiplomaText(level: PreviousLevel): string {
  return `Mangler diplom fra Trener ${level}`;
}

/** Fullført før portalen: den som har Trener 2, har også Trener 1. */
export function parseLevelBeforePortal(value: string): PreviousLevel | null {
  return value === "1" ? 1 : value === "2" ? 2 : null;
}

export async function previousLevelForCourse(
  client: SupabaseClient,
  courseRunId: string,
): Promise<PreviousLevel | null> {
  const { data, error } = await client
    .from("course_runs")
    .select("course_templates!inner(code)")
    .eq("id", courseRunId)
    .maybeSingle();
  if (error) throw new Error("Fikk ikke lest kurset.");
  const template = (
    data as unknown as { course_templates?: { code: string } } | null
  )?.course_templates;
  return template ? previousLevel(template.code) : null;
}

const BATCH_SIZE = 200;

/** Hvem av personene som har nivået, med diplom eller fra før portalen. */
export async function profilesWithLevel(
  client: SupabaseClient,
  profileIds: readonly string[],
  level: PreviousLevel,
): Promise<Set<string>> {
  const result = new Set<string>();
  for (let start = 0; start < profileIds.length; start += BATCH_SIZE) {
    const batch = profileIds.slice(start, start + BATCH_SIZE);
    const [diplomas, registered] = await Promise.all([
      client
        .from("enrollments")
        .select(
          "profile_id,certificates!inner(id),course_runs!enrollments_course_run_id_fkey!inner(course_templates!inner(code))",
        )
        .in("profile_id", batch)
        .eq("course_runs.course_templates.code", `T${level}`),
      client
        .from("profiles")
        .select("id")
        .in("id", batch)
        .gte("level_before_portal", level),
    ]);
    if (diplomas.error || registered.error) {
      throw new Error("Fikk ikke lest diplomene.");
    }
    for (const row of diplomas.data ?? []) result.add(row.profile_id);
    for (const row of registered.data ?? []) result.add(row.id);
  }
  return result;
}
