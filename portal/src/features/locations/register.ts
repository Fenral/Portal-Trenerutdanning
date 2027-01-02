import type { SupabaseClient } from "@supabase/supabase-js";

import { isTemplateRun } from "@/features/courses/move-targets";

/**
 * Kursstedregisteret: stedene kursene allerede holdes på, slik de står på
 * /admin/kurssteder. Et nytt kurs velger sted herfra og arver adresse og
 * koordinater, så kartet og reiseveien virker fra første dag.
 */
export type RegisteredLocation = Readonly<{
  name: string;
  address: string | null;
  lat: number | null;
  lng: number | null;
  /** Trinnene som har hatt kurs her, f.eks. ["T1"]. */
  levels: readonly string[];
}>;

export type LocationRow = Readonly<{
  location_name: string | null;
  location_address?: string | null;
  location_lat?: number | null;
  location_lng?: number | null;
  start_year: number;
  level?: string | null;
}>;

function comparable(name: string): string {
  return name.trim().toLocaleLowerCase("nb-NO").replace(/\s+/g, " ");
}

function completeness(row: LocationRow): number {
  return (
    (row.location_address ? 1 : 0) +
    (row.location_lat !== null && row.location_lat !== undefined ? 2 : 0)
  );
}

/**
 * Ett innslag per sted (uavhengig av store/små bokstaver). Når samme sted har
 * flere kurs, vinner raden med mest utfylt adresse, deretter den nyeste.
 */
export function buildLocationRegister(
  rows: readonly LocationRow[],
): RegisteredLocation[] {
  const best = new Map<string, LocationRow>();
  const levels = new Map<string, Set<string>>();

  for (const row of rows) {
    const name = row.location_name?.trim();
    if (!name) continue;
    const key = comparable(name);
    const current = best.get(key);
    if (
      !current ||
      completeness(row) > completeness(current) ||
      (completeness(row) === completeness(current) &&
        row.start_year > current.start_year)
    ) {
      best.set(key, row);
    }
    if (row.level) {
      const set = levels.get(key) ?? new Set<string>();
      set.add(row.level);
      levels.set(key, set);
    }
  }

  return [...best.entries()]
    .map(([key, row]) => ({
      name: row.location_name!.trim(),
      address: row.location_address ?? null,
      lat: row.location_lat ?? null,
      lng: row.location_lng ?? null,
      levels: [...(levels.get(key) ?? [])].sort(),
    }))
    .sort((a, b) => a.name.localeCompare(b.name, "nb"));
}

export function findRegisteredLocation(
  register: readonly RegisteredLocation[],
  name: string,
): RegisteredLocation | null {
  const key = comparable(name);
  if (!key) return null;
  return register.find((location) => comparable(location.name) === key) ?? null;
}

type RunRow = LocationRow & {
  title: string;
  course_templates?: { code: string } | { code: string }[] | null;
};

function levelCode(row: RunRow): string | null {
  const template = Array.isArray(row.course_templates)
    ? row.course_templates[0]
    : row.course_templates;
  return template?.code ?? null;
}

export async function loadLocationRegister(
  adminClient: SupabaseClient,
): Promise<RegisteredLocation[]> {
  const full = await adminClient
    .from("course_runs")
    .select(
      "title,location_name,location_address,location_lat,location_lng,start_year,course_templates(code)",
    )
    .not("location_name", "is", null);

  // Uten adressekolonnene (migreringen er ikke kjørt) holder navnene.
  const result = full.error
    ? await adminClient
        .from("course_runs")
        .select("title,location_name,start_year,course_templates(code)")
        .not("location_name", "is", null)
    : full;
  if (result.error) throw new Error("LOCATION_REGISTER_QUERY_FAILED");

  return buildLocationRegister(
    // «Malkurs» er ikke et sted noen møter opp.
    ((result.data ?? []) as RunRow[])
      .filter((row) => !isTemplateRun(row.title))
      .map((row) => ({ ...row, level: levelCode(row) })),
  );
}
