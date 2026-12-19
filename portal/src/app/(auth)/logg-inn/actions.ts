"use server";

import { redirect } from "next/navigation";

import {
  CHANGE_PASSWORD_PATH,
  LOGIN_PATH,
  homePathForUser,
  mustChangePassword,
} from "@/features/access/session";
import { allowAttempt } from "@/features/access/attempt-limit";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";

function fail(reason: string): never {
  redirect(`${LOGIN_PATH}?feil=${reason}`);
}

export async function signInAction(formData: FormData): Promise<never> {
  const rawEmail = formData.get("email");
  const rawPassword = formData.get("password");
  const email =
    typeof rawEmail === "string" ? rawEmail.trim().toLowerCase() : "";
  const password = typeof rawPassword === "string" ? rawPassword : "";

  if (!email || !password) fail("mangler");

  if (!(await allowAttempt("innlogging", email))) fail("for-mange");

  const client = await createSupabaseServerClient();
  const { data, error } = await client.auth.signInWithPassword({
    email,
    password,
  });

  // Samme melding for ukjent e-post, feil passord og sperret konto, slik at
  // skjemaet ikke avslører hvem som har bruker i portalen.
  if (error || !data.user) fail("ugyldig");

  const adminClient = createSupabaseAdminClient();
  const { data: account, error: accountError } = await adminClient
    .from("user_accounts")
    .select("profile_id")
    .eq("user_id", data.user.id)
    .eq("is_active", true)
    .maybeSingle();

  if (accountError || !account) {
    await client.auth.signOut();
    fail("ugyldig");
  }

  if (mustChangePassword(data.user)) redirect(CHANGE_PASSWORD_PATH);

  redirect(await homePathForUser(data.user.id));
}
