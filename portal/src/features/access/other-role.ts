import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * Om den innloggede også er kurslærer. Samme regel som kurslærersidene
 * bruker, så lenken i administratorens meny aldri fører til en stengt side.
 */
export async function isCourseTeacher(
  userId: string,
  adminClient: SupabaseClient,
): Promise<boolean> {
  const account = await adminClient
    .from("user_accounts")
    .select("profile_id")
    .eq("user_id", userId)
    .eq("is_active", true)
    .maybeSingle();
  if (account.error) throw new Error("TEACHER_ROLE_LOOKUP_FAILED");
  if (!account.data) return false;

  const roles = await adminClient
    .from("role_assignments")
    .select("id")
    .eq("profile_id", account.data.profile_id)
    .in("role", ["course_teacher", "course_lead"])
    .is("revoked_at", null)
    .limit(1);
  if (roles.error) throw new Error("TEACHER_ROLE_LOOKUP_FAILED");
  return (roles.data ?? []).length > 0;
}
