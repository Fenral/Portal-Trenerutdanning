import type { SupabaseClient } from "@supabase/supabase-js";

export type LeadOption = Readonly<{
  id: string;
  display_name: string;
  club_name: string | null;
}>;

/**
 * Hvem kan velges som kursleder.
 *
 * ADM-07: bare profiler med en AKTIV kurslærer-, kursleder- eller
 * administratorrolle, pluss personer som ikke er deltakere noe sted. Å kunne
 * velge en student som kursleder er en feil som venter på å bli gjort. I en ny
 * portal finnes ingen kurslærere ennå (rollen gis per kurs), derfor er også
 * personer uten påmelding med, slik at det første kurset kan opprettes.
 */
export async function loadLeadOptions(
  adminClient: SupabaseClient,
): Promise<LeadOption[]> {
  const [profilesResult, rolesResult, enrolledResult] = await Promise.all([
    adminClient
      .from("profiles")
      .select("id,display_name,club_name")
      .not("normalized_email", "like", "%@trenerutdanning.invalid")
      .order("display_name"),
    adminClient
      .from("role_assignments")
      .select("profile_id")
      .in("role", ["course_lead", "course_teacher", "administrator"])
      .is("revoked_at", null),
    adminClient.from("enrollments").select("profile_id"),
  ]);

  if (profilesResult.error || rolesResult.error || enrolledResult.error) {
    throw new Error("COURSE_LEAD_OPTIONS_QUERY_FAILED");
  }

  const eligible = new Set(
    (rolesResult.data ?? []).map(
      (row) => (row as { profile_id: string }).profile_id,
    ),
  );
  const enrolled = new Set(
    (enrolledResult.data ?? []).map(
      (row) => (row as { profile_id: string }).profile_id,
    ),
  );
  return ((profilesResult.data ?? []) as LeadOption[]).filter(
    (profile) => eligible.has(profile.id) || !enrolled.has(profile.id),
  );
}
