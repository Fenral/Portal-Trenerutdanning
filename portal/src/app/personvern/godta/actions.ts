"use server";

import { redirect } from "next/navigation";

import { LOGIN_PATH, homePathForUser } from "@/features/access/session";
import {
  PRIVACY_ACCEPT_PATH,
  PRIVACY_VERSION,
} from "@/features/privacy/policy";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function acceptPrivacyAction(formData: FormData): Promise<never> {
  const client = await createSupabaseServerClient();
  const {
    data: { user },
  } = await client.auth.getUser();
  if (!user) redirect(LOGIN_PATH);

  if (formData.get("godtar") !== "on") {
    redirect(`${PRIVACY_ACCEPT_PATH}?feil=mangler`);
  }

  const adminClient = createSupabaseAdminClient();
  const { data: account } = await adminClient
    .from("user_accounts")
    .select("profile_id")
    .eq("user_id", user.id)
    .eq("is_active", true)
    .maybeSingle();

  // Sporet av hvem som godtok hvilken versjon, og når.
  const { error: auditError } = await adminClient.from("audit_events").insert({
    actor_profile_id: account?.profile_id ?? null,
    action: "privacy.accepted",
    entity_type: "profile",
    entity_id: account?.profile_id ?? user.id,
    after_data: { version: PRIVACY_VERSION },
  });
  if (auditError) redirect(`${PRIVACY_ACCEPT_PATH}?feil=lagring`);

  const { error } = await adminClient.auth.admin.updateUserById(user.id, {
    app_metadata: { privacy_accepted_version: PRIVACY_VERSION },
  });
  if (error) redirect(`${PRIVACY_ACCEPT_PATH}?feil=lagring`);

  redirect(await homePathForUser(user.id));
}
