import { notFound } from "next/navigation";

import type { SupabaseClient } from "@supabase/supabase-js";

import { isAdministrator } from "@/features/access/require-administrator";
import { requireSignedInUser } from "@/features/access/session";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export type AdministratorActor = Readonly<{
  userId: string;
  profileId: string;
  adminClient: SupabaseClient;
}>;

/**
 * Serverhandlinger nås direkte, uten å gå gjennom admin-layouten. Hver
 * handling som bruker tjenestenøkkelen må derfor selv bekrefte at den som
 * kaller er utdanningsansvarlig.
 */
export async function requireAdministratorActor(): Promise<AdministratorActor> {
  const client = await createSupabaseServerClient();
  const user = await requireSignedInUser(client);
  const adminClient = createSupabaseAdminClient();

  if (!(await isAdministrator(user.id, adminClient))) notFound();

  const { data: account, error } = await adminClient
    .from("user_accounts")
    .select("profile_id")
    .eq("user_id", user.id)
    .eq("is_active", true)
    .maybeSingle();
  if (error || !account) notFound();

  return { userId: user.id, profileId: account.profile_id, adminClient };
}
