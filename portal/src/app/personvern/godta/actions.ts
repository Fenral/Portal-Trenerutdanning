"use server";

import { redirect } from "next/navigation";

import { LOGIN_PATH, homePathForUser } from "@/features/access/session";
import { PRIVACY_ACCEPT_PATH } from "@/features/privacy/policy";
import { recordPrivacyRead } from "@/features/privacy/record";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function acceptPrivacyAction(formData: FormData): Promise<never> {
  const client = await createSupabaseServerClient();
  const {
    data: { user },
  } = await client.auth.getUser();
  if (!user) redirect(LOGIN_PATH);

  if (formData.get("lest") !== "on") {
    redirect(`${PRIVACY_ACCEPT_PATH}?feil=mangler`);
  }

  const recorded = await recordPrivacyRead(createSupabaseAdminClient(), user);
  if (!recorded) redirect(`${PRIVACY_ACCEPT_PATH}?feil=lagring`);

  redirect(await homePathForUser(user.id));
}
