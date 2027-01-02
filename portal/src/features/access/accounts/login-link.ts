import type { SupabaseClient } from "@supabase/supabase-js";

import { hashInvitationToken } from "@/features/access/invitations/token";

export const LOGIN_LINK_PATH = "/ny-tilgang";

export type LoginLinkState = "valid" | "used" | "expired" | "invalid";

type LoginLinkRow = Readonly<{
  id: string;
  profile_id: string;
  user_id: string;
  expires_at: string;
  used_at: string | null;
}>;

function looksLikeToken(rawToken: string): boolean {
  return /^[A-Za-z0-9_-]{40,64}$/.test(rawToken);
}

async function findLink(
  adminClient: SupabaseClient,
  rawToken: string,
): Promise<LoginLinkRow | null> {
  if (!looksLikeToken(rawToken)) return null;

  const { data, error } = await adminClient
    .from("login_links")
    .select("id,profile_id,user_id,expires_at,used_at")
    .eq("token_hash", hashInvitationToken(rawToken))
    .maybeSingle();
  if (error) throw new Error("LOGIN_LINK_LOOKUP_FAILED");

  return (data as LoginLinkRow | null) ?? null;
}

function stateOf(link: LoginLinkRow | null, now: Date): LoginLinkState {
  if (!link) return "invalid";
  if (link.used_at) return "used";
  if (new Date(link.expires_at) <= now) return "expired";
  return "valid";
}

/** Bare for visning: bruker ikke opp lenken. */
export async function inspectLoginLink(
  adminClient: SupabaseClient,
  rawToken: string,
): Promise<LoginLinkState> {
  return stateOf(await findLink(adminClient, rawToken), new Date());
}

/**
 * Bruker opp lenken og gir tilbake et engangsbevis fra Supabase Auth som
 * serveren straks bytter i en sesjon. Lenken merkes brukt FØR beviset lages,
 * og oppdateringen krever at den fortsatt er ubrukt, slik at to samtidige
 * forsøk ikke begge kan lykkes.
 */
export async function redeemLoginLink(
  adminClient: SupabaseClient,
  rawToken: string,
): Promise<
  | Readonly<{ state: "valid"; tokenHash: string }>
  | Readonly<{ state: Exclude<LoginLinkState, "valid"> }>
> {
  const link = await findLink(adminClient, rawToken);
  const state = stateOf(link, new Date());
  if (state !== "valid" || !link) return { state: state as "invalid" };

  const claimed = await adminClient
    .from("login_links")
    .update({ used_at: new Date().toISOString() })
    .eq("id", link.id)
    .is("used_at", null)
    .select("id");
  if (claimed.error) throw new Error("LOGIN_LINK_CLAIM_FAILED");
  if ((claimed.data ?? []).length !== 1) return { state: "used" };

  // Personen kan ha fått flere lenker, på e-post og fra administrator. Når én
  // er brukt, skal ingen av de andre kunne åpne kontoen.
  const others = await adminClient
    .from("login_links")
    .delete()
    .eq("profile_id", link.profile_id)
    .is("used_at", null);
  if (others.error) throw new Error("LOGIN_LINK_CLAIM_FAILED");

  const account = await adminClient
    .from("user_accounts")
    .select("normalized_email,is_active")
    .eq("user_id", link.user_id)
    .eq("profile_id", link.profile_id)
    .maybeSingle();
  if (account.error) throw new Error("LOGIN_LINK_ACCOUNT_FAILED");
  // Sperret eller frakoblet etter at lenken ble laget: lenken gir ingenting.
  if (!account.data?.is_active) return { state: "invalid" };

  // Lenken gir bare adgang til å lage nytt passord, også når den kommer fra
  // «Glemt passord». Det gamle passordet virker til det nye er lagret.
  const flagged = await adminClient.auth.admin.updateUserById(link.user_id, {
    app_metadata: { must_change_password: true },
  });
  if (flagged.error) throw new Error("LOGIN_LINK_SESSION_FAILED");

  const generated = await adminClient.auth.admin.generateLink({
    type: "magiclink",
    email: account.data.normalized_email,
  });
  const tokenHash = generated.data?.properties?.hashed_token;
  if (generated.error || !tokenHash) {
    throw new Error("LOGIN_LINK_SESSION_FAILED");
  }

  return { state: "valid", tokenHash };
}
