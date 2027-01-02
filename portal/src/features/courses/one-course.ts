import type { SupabaseClient } from "@supabase/supabase-js";

import { osloToday } from "@/features/announcements/announcements";

/**
 * En deltaker kan bare være på ett kurs om gangen på Trener 1–3 (Sivert
 * 02.01.2027). Databasen håndhever det (private.enforce_one_active_course);
 * dette er for å si fra før lagringen. Andre kurstyper, som etterutdanning
 * ved siden av, omfattes ikke.
 */
export const ALREADY_ACTIVE_ERROR = "ENROLLMENT_ALREADY_ACTIVE";

const LIMITED_TEMPLATES = ["T1", "T2", "T3"];

/** Gjelder regelen kurset? null er et nytt kurs, og det er alltid Trener 1–3. */
export async function allowsOneCourseOnly(
  client: SupabaseClient,
  courseRunId: string | null,
): Promise<boolean> {
  if (!courseRunId) return true;
  const { count, error } = await client
    .from("course_runs")
    .select("id,course_templates!inner(code)", { count: "exact", head: true })
    .eq("id", courseRunId)
    .gte("ends_on", osloToday(new Date()))
    .in("course_templates.code", LIMITED_TEMPLATES);
  if (error) throw new Error("Fikk ikke lest kurset.");
  return (count ?? 0) > 0;
}

/** Kurset hver person er på nå, der kurset ikke er over. */
export async function activeCourses(
  client: SupabaseClient,
  profileIds: readonly string[],
): Promise<Map<string, string>> {
  if (profileIds.length === 0) return new Map();
  const { data, error } = await client
    .from("enrollments")
    .select(
      "profile_id,course_runs!enrollments_course_run_id_fkey!inner(title,ends_on,course_templates!inner(code))",
    )
    .eq("status", "active")
    .in("profile_id", [...profileIds])
    .gte("course_runs.ends_on", osloToday(new Date()))
    .in("course_runs.course_templates.code", LIMITED_TEMPLATES);
  if (error) throw new Error("Fikk ikke lest påmeldingene.");
  return new Map(
    (
      (data ?? []) as unknown as ReadonlyArray<{
        profile_id: string;
        course_runs: { title: string };
      }>
    ).map((row) => [row.profile_id, row.course_runs.title]),
  );
}
