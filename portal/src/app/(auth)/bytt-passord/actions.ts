"use server";

import { redirect } from "next/navigation";

import { validateNewPassword } from "@/features/access/accounts/password";
import {
  CHANGE_PASSWORD_PATH,
  LOGIN_PATH,
  homePathForUser,
} from "@/features/access/session";
import { hasAcceptedPrivacy } from "@/features/privacy/policy";
import { recordPrivacyRead } from "@/features/privacy/record";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { isDemoMode } from "@/lib/supabase/environment";
import { createSupabaseServerClient } from "@/lib/supabase/server";

function fail(reason: string): never {
  redirect(`${CHANGE_PASSWORD_PATH}?feil=${reason}`);
}

export async function changePasswordAction(formData: FormData): Promise<never> {
  const rawPassword = formData.get("password");
  const rawConfirmation = formData.get("confirmation");
  const password = typeof rawPassword === "string" ? rawPassword : "";
  const confirmation =
    typeof rawConfirmation === "string" ? rawConfirmation : "";

  const client = await createSupabaseServerClient();
  const {
    data: { user },
  } = await client.auth.getUser();
  if (!user) redirect(LOGIN_PATH);

  const askPrivacy = !isDemoMode() && !hasAcceptedPrivacy(user);
  if (askPrivacy && formData.get("lest") !== "on") fail("privacy");

  const problem = validateNewPassword({ password, confirmation });
  if (problem) fail(problem);
  if (password.length > 72) fail("too_long");

  const { error } = await client.auth.updateUser({ password });
  if (error) {
    // Supabase avviser bl.a. samme passord som før og for svake passord.
    fail(error.code === "same_password" ? "same_as_current" : "rejected");
  }

  // Flagget kan bare fjernes med tjenestenøkkelen (app_metadata), og først
  // etter at passordet faktisk er byttet.
  const adminClient = createSupabaseAdminClient();
  const { error: flagError } = await adminClient.auth.admin.updateUserById(
    user.id,
    { app_metadata: { must_change_password: false } },
  );
  if (flagError) fail("rejected");

  // Passordet er alt byttet. Feiler lagringen her, spør portalen om det samme
  // på /personvern/godta før noe annet åpnes.
  if (askPrivacy) await recordPrivacyRead(adminClient, user);

  redirect(await homePathForUser(user.id));
}
