"use server";

import { redirect } from "next/navigation";

import {
  LOGIN_LINK_PATH,
  redeemLoginLink,
} from "@/features/access/accounts/login-link";
import { CHANGE_PASSWORD_PATH } from "@/features/access/session";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function redeemLoginLinkAction(
  formData: FormData,
): Promise<never> {
  const rawToken = formData.get("kode");
  const token = typeof rawToken === "string" ? rawToken : "";

  const result = await redeemLoginLink(createSupabaseAdminClient(), token);
  if (result.state !== "valid") {
    redirect(`${LOGIN_LINK_PATH}?status=${result.state}`);
  }

  const client = await createSupabaseServerClient();
  // En eventuell annen bruker på samme maskin logges ut først.
  await client.auth.signOut();
  const { error } = await client.auth.verifyOtp({
    type: "magiclink",
    token_hash: result.tokenHash,
  });
  if (error) redirect(`${LOGIN_LINK_PATH}?status=invalid`);

  // Kontoen har `must_change_password`, så neste stopp er alltid eget passord.
  redirect(CHANGE_PASSWORD_PATH);
}
