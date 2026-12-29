import type { SupabaseClient } from "@supabase/supabase-js";

import type { FieldInstructor } from "./season";

/**
 * Kurslærerlista: hvem som kan holde hvilke nivåer (Sivert 29.12.2026). Den
 * gir ingen tilgang i seg selv, men er lista administrator velger fra når et
 * kurs får kurslærere.
 */
export async function loadInstructors(
  adminClient: SupabaseClient,
): Promise<FieldInstructor[]> {
  const levels = await adminClient
    .from("instructor_levels")
    .select("profile_id,level")
    .order("level");
  if (levels.error) throw new Error("INSTRUCTORS_QUERY_FAILED");

  const levelsByProfile = new Map<string, number[]>();
  for (const row of (levels.data ?? []) as ReadonlyArray<{
    profile_id: string;
    level: number;
  }>) {
    levelsByProfile.set(row.profile_id, [
      ...(levelsByProfile.get(row.profile_id) ?? []),
      row.level,
    ]);
  }
  if (levelsByProfile.size === 0) return [];

  const profiles = await adminClient
    .from("profiles")
    .select("id,display_name,club_name")
    .in("id", [...levelsByProfile.keys()])
    .not("normalized_email", "like", "%@anonymisert.invalid")
    .order("display_name");
  if (profiles.error) throw new Error("INSTRUCTORS_QUERY_FAILED");

  return (
    (profiles.data ?? []) as ReadonlyArray<{
      id: string;
      display_name: string;
      club_name: string | null;
    }>
  ).map((profile) => ({
    id: profile.id,
    name: profile.display_name,
    club: profile.club_name,
    levels: levelsByProfile.get(profile.id) ?? [],
  }));
}
