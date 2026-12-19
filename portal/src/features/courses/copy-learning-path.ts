import type { SupabaseClient } from "@supabase/supabase-js";

export type LearningPathSource = Readonly<{ id: string; title: string }>;

/**
 * Kurs på samme nivå som har et publisert læringsløp, nyeste først.
 * Brukes som kilde når et nytt kurs skal få løpet sitt.
 */
export async function listLearningPathSources(
  adminClient: SupabaseClient,
  templateId: string,
  excludeCourseRunId?: string,
): Promise<LearningPathSource[]> {
  const runs = await adminClient
    .from("course_runs")
    .select("id,title,start_year,starts_on")
    .eq("template_id", templateId)
    .order("start_year", { ascending: false })
    .order("starts_on", { ascending: false });
  if (runs.error) throw new Error("LEARNING_PATH_SOURCES_QUERY_FAILED");

  const candidates = (runs.data ?? []).filter(
    (run) => run.id !== excludeCourseRunId,
  );
  if (candidates.length === 0) return [];

  const paths = await adminClient
    .from("learning_paths")
    .select("course_run_id")
    .eq("status", "published")
    .in(
      "course_run_id",
      candidates.map((run) => run.id),
    );
  if (paths.error) throw new Error("LEARNING_PATH_SOURCES_QUERY_FAILED");

  const published = new Set(
    (paths.data ?? []).map((path) => path.course_run_id as string),
  );
  return candidates
    .filter((run) => published.has(run.id))
    .map((run) => ({ id: run.id, title: run.title }));
}

export async function courseHasLearningPath(
  adminClient: SupabaseClient,
  courseRunId: string,
): Promise<boolean> {
  const { count, error } = await adminClient
    .from("learning_paths")
    .select("id", { count: "exact", head: true })
    .eq("course_run_id", courseRunId);
  if (error) throw new Error("LEARNING_PATH_LOOKUP_FAILED");
  return (count ?? 0) > 0;
}

/**
 * Kopierer løpet med innlogget brukers klient: databasefunksjonen avgjør selv
 * om brukeren er utdanningsansvarlig.
 */
export async function copyLearningPath(
  userClient: SupabaseClient,
  sourceCourseRunId: string,
  targetCourseRunId: string,
): Promise<Readonly<{ ok: true } | { ok: false; code: string }>> {
  const { error } = await userClient.rpc("copy_learning_path", {
    source_course_run_id: sourceCourseRunId,
    target_course_run_id: targetCourseRunId,
  });
  return error ? { ok: false, code: error.message } : { ok: true };
}
