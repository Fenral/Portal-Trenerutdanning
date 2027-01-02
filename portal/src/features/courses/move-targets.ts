import type { SupabaseClient } from "@supabase/supabase-js";

export type MoveTarget = Readonly<{
  id: string;
  label: string;
  ended: boolean;
}>;

/** Malkursene i den ekte databasen er til å kopiere fra, aldri til deltakere. */
export function isTemplateRun(title: string): boolean {
  return / · mal$/.test(title);
}

/**
 * Kursene en deltaker kan flyttes til: samme nivå, neste kurs først. Avsluttede
 * kurs er med til slutt, så en feil kan angres.
 */
export async function loadMoveTargets(
  admin: SupabaseClient,
  templateId: string,
  courseRunId: string,
  today = new Date().toISOString().slice(0, 10),
): Promise<readonly MoveTarget[]> {
  const { data, error } = await admin
    .from("course_runs")
    .select("id,title,start_year,ends_on")
    .eq("template_id", templateId)
    .neq("id", courseRunId)
    .neq("status", "cancelled")
    .order("starts_on");
  if (error) throw new Error(error.message);
  const targets = data
    .filter((run) => !isTemplateRun(run.title as string))
    .map((run) => ({
      id: run.id as string,
      label: (run.title as string).includes(String(run.start_year))
        ? (run.title as string)
        : `${run.title} ${run.start_year}`,
      ended: (run.ends_on as string) < today,
    }));
  return [
    ...targets.filter((target) => !target.ended),
    ...targets.filter((target) => target.ended).reverse(),
  ];
}
