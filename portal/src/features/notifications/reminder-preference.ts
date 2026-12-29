import type { SupabaseClient } from "@supabase/supabase-js";

/** Studentens valg om påminnelser på e-post; null (= på) til de skrus av. */
export async function loadReminderPreference(
  client: SupabaseClient,
): Promise<boolean | null> {
  const result = await client
    .from("notification_preferences")
    .select("reminder_emails")
    .maybeSingle();
  if (result.error) throw new Error(result.error.message);
  return (
    (result.data as { reminder_emails: boolean } | null)?.reminder_emails ??
    null
  );
}
