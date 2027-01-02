import type { SupabaseClient, User } from "@supabase/supabase-js";

import { PRIVACY_VERSION } from "./policy";

/**
 * Lagrer at brukeren har lest gjeldende personvernerklæring: først sporet av
 * hvem, hvilken versjon og når, så flagget portalen sjekker. Dette er en
 * bekreftelse på at informasjonen er gitt, ikke et samtykke. Navnene i
 * databasen («accepted») er beholdt fra før.
 */
export async function recordPrivacyRead(
  adminClient: SupabaseClient,
  user: Pick<User, "id">,
): Promise<boolean> {
  const { data: account } = await adminClient
    .from("user_accounts")
    .select("profile_id")
    .eq("user_id", user.id)
    .eq("is_active", true)
    .maybeSingle();

  const { error: auditError } = await adminClient.from("audit_events").insert({
    actor_profile_id: account?.profile_id ?? null,
    action: "privacy.accepted",
    entity_type: "profile",
    entity_id: account?.profile_id ?? user.id,
    after_data: { version: PRIVACY_VERSION },
  });
  if (auditError) return false;

  const { error } = await adminClient.auth.admin.updateUserById(user.id, {
    app_metadata: { privacy_accepted_version: PRIVACY_VERSION },
  });
  return !error;
}
