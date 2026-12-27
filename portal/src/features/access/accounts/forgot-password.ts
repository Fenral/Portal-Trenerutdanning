import type { SupabaseClient } from "@supabase/supabase-js";

import { buildInvitationToken } from "@/features/access/invitations/token";
import { createNotificationTransportFromEnvironment } from "@/features/notifications/smtp-transport";
import { BRAND_NAME } from "@/lib/brand";
import { getApplicationUrl } from "@/lib/supabase/environment";

import { LOGIN_LINK_PATH } from "./login-link";

export const FORGOT_PASSWORD_PATH = "/glemt-passord";
export const RESET_LINK_HOURS = 2;

export function resetMailText(
  person: Readonly<{ displayName: string; loginToken: string }>,
  applicationUrl: string,
): string {
  const base = applicationUrl.replace(/\/+$/, "");
  return [
    `Hei ${person.displayName},`,
    "",
    `åpne lenken under for å lage et nytt passord til ${BRAND_NAME}:`,
    `${base}${LOGIN_LINK_PATH}?kode=${person.loginToken}`,
    "",
    `Lenken virker én gang, i ${RESET_LINK_HOURS} timer.`,
    "",
    "Har du ikke bedt om dette, kan du se bort fra e-posten. Da er passordet ditt det samme som før.",
    "",
    "Vennlig hilsen",
    "Norges Golfforbund",
  ].join("\n");
}

/**
 * Sender en lenke til den som har glemt passordet. Det gamle passordet virker
 * til lenken er brukt, ellers kunne hvem som helst låst ute andre ved å
 * skrive inn e-posten deres.
 *
 * Gir `false` uten feilmelding når e-posten ikke har en åpen innlogging. Det
 * skal aldri vises til den som spør.
 */
export async function sendPasswordReset(
  adminClient: SupabaseClient,
  email: string,
): Promise<boolean> {
  const account = await adminClient
    .from("user_accounts")
    .select("user_id,profile_id,normalized_email,profiles(display_name)")
    .eq("normalized_email", email)
    .eq("is_active", true)
    .order("linked_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (account.error) throw new Error("PASSWORD_RESET_LOOKUP_FAILED");
  if (!account.data) return false;

  const { user_id: userId, profile_id: profileId } = account.data;
  const profile = account.data.profiles as unknown as Readonly<{
    display_name: string;
  }> | null;

  // Bare lenker personen selv har bedt om erstattes. En lenke fra
  // utdanningsansvarlig skal fortsatt virke.
  const cleared = await adminClient
    .from("login_links")
    .delete()
    .eq("profile_id", profileId)
    .eq("created_by", profileId)
    .is("used_at", null);
  if (cleared.error) throw new Error("PASSWORD_RESET_LINK_FAILED");

  const token = buildInvitationToken();
  const inserted = await adminClient.from("login_links").insert({
    profile_id: profileId,
    user_id: userId,
    token_hash: token.tokenHash,
    created_by: profileId,
    expires_at: new Date(
      Date.now() + RESET_LINK_HOURS * 60 * 60 * 1000,
    ).toISOString(),
  });
  if (inserted.error) throw new Error("PASSWORD_RESET_LINK_FAILED");

  await createNotificationTransportFromEnvironment().sendEmail({
    to: account.data.normalized_email,
    subject: `Nytt passord til ${BRAND_NAME}`,
    text: resetMailText(
      {
        displayName: profile?.display_name ?? "",
        loginToken: token.rawToken,
      },
      getApplicationUrl(),
    ),
    correlationId: profileId,
  });
  return true;
}
