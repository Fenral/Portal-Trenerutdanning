"use server";

import { redirect } from "next/navigation";
import { after } from "next/server";

import {
  FORGOT_PASSWORD_PATH,
  sendPasswordReset,
} from "@/features/access/accounts/forgot-password";
import { isLoginMailConfigured } from "@/features/access/accounts/login-mail";
import { allowAttempt } from "@/features/access/attempt-limit";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export async function requestPasswordResetAction(
  formData: FormData,
): Promise<never> {
  const rawEmail = formData.get("email");
  const email =
    typeof rawEmail === "string" ? rawEmail.trim().toLowerCase() : "";

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    redirect(`${FORGOT_PASSWORD_PATH}?feil=mangler`);
  }
  if (!isLoginMailConfigured()) redirect(FORGOT_PASSWORD_PATH);
  if (
    !(await allowAttempt("glemt-passord", email, { perAccount: 3, perIp: 30 }))
  ) {
    redirect(`${FORGOT_PASSWORD_PATH}?feil=for-mange`);
  }

  // Oppslag og utsending skjer etter svaret. Ellers ville svartiden avslørt
  // hvilke e-postadresser som har bruker.
  after(async () => {
    try {
      await sendPasswordReset(createSupabaseAdminClient(), email);
    } catch (error) {
      console.error(
        "Lenke til nytt passord ble ikke sendt",
        error instanceof Error ? error.message : "ukjent feil",
      );
    }
  });

  redirect(`${FORGOT_PASSWORD_PATH}?status=sendt`);
}
