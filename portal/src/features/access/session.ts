import type { User } from "@supabase/supabase-js";
import { notFound, redirect } from "next/navigation";

import { isAdministrator } from "@/features/access/require-administrator";
import {
  PRIVACY_ACCEPT_PATH,
  hasAcceptedPrivacy,
} from "@/features/privacy/policy";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { isDemoMode } from "@/lib/supabase/environment";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const LOGIN_PATH = "/logg-inn";
export const CHANGE_PASSWORD_PATH = "/bytt-passord";

/**
 * Engangspassord fra utdanningsansvarlig må byttes før portalen åpnes.
 * Flagget ligger i `app_metadata`, som bare tjenestenøkkelen kan skrive.
 */
export function mustChangePassword(user: Pick<User, "app_metadata">): boolean {
  return user.app_metadata?.must_change_password === true;
}

/**
 * Hvor en bruker uten sesjon sendes. I demomodus finnes ingen innlogging
 * (rollelenkene på forsiden brukes), så der beholdes 404 som før.
 */
export function rejectSignedOut(): never {
  if (isDemoMode()) notFound();
  redirect(LOGIN_PATH);
}

type ServerClient = Awaited<ReturnType<typeof createSupabaseServerClient>>;

/** Felles vakt for alle innloggede flater (deltaker, kurslærer, admin). */
export async function requireSignedInUser(client: ServerClient): Promise<User> {
  const {
    data: { user },
  } = await client.auth.getUser();

  if (!user) rejectSignedOut();
  if (mustChangePassword(user)) redirect(CHANGE_PASSWORD_PATH);
  // Demobrukerne er fiktive og har ingenting å godta.
  if (!isDemoMode() && !hasAcceptedPrivacy(user)) redirect(PRIVACY_ACCEPT_PATH);

  return user;
}

/**
 * Forsiden til brukerens høyeste rolle: utdanningsansvarlig, så kurslærer,
 * ellers deltaker. Rollene leses med tjenestenøkkelen, fordi RLS ellers
 * lar en administrator se alles tildelinger.
 */
export async function homePathForUser(userId: string): Promise<string> {
  const adminClient = createSupabaseAdminClient();

  if (await isAdministrator(userId, adminClient)) return "/admin";

  const { data: account, error: accountError } = await adminClient
    .from("user_accounts")
    .select("profile_id")
    .eq("user_id", userId)
    .eq("is_active", true)
    .maybeSingle();
  if (accountError) throw new Error("HOME_PATH_LOOKUP_FAILED");
  if (!account) return "/student";

  const { count, error: roleError } = await adminClient
    .from("role_assignments")
    .select("id", { count: "exact", head: true })
    .eq("profile_id", account.profile_id)
    .in("role", ["course_teacher", "course_lead"])
    .is("revoked_at", null);
  if (roleError) throw new Error("HOME_PATH_LOOKUP_FAILED");

  return (count ?? 0) > 0 ? "/teacher" : "/student";
}
