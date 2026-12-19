import { createHash } from "node:crypto";

import { headers } from "next/headers";

import { createSupabaseAdminClient } from "@/lib/supabase/admin";

/**
 * Grense på innloggingsforsøk, per e-post og per IP-adresse.
 *
 * Per e-post: 10 forsøk på 15 minutter stopper gjetting mot én konto.
 * Per IP: 60 forsøk på 15 minutter, høyt nok til at en hel klasse bak samme
 * nett (klubbhus, skole) kan logge inn samtidig.
 *
 * Grensen slipper gjennom hvis telleren ikke svarer (for eksempel før
 * migrasjonen er kjørt): en feil i telleren skal ikke stenge alle ute.
 */
export const ATTEMPT_WINDOW_SECONDS = 15 * 60;
export const MAX_ATTEMPTS_PER_ACCOUNT = 10;
export const MAX_ATTEMPTS_PER_IP = 60;

export function attemptKey(kind: string, value: string): string {
  const digest = createHash("sha256")
    .update(value.trim().toLowerCase(), "utf8")
    .digest("hex");
  return `${kind}:${digest}`;
}

export function clientIpFrom(headerList: Headers): string {
  const forwarded = headerList.get("x-forwarded-for");
  const first = forwarded?.split(",")[0]?.trim();
  return first || headerList.get("x-real-ip")?.trim() || "ukjent";
}

async function register(key: string, max: number): Promise<boolean> {
  try {
    const client = createSupabaseAdminClient();
    const { data, error } = await client.rpc("register_auth_attempt", {
      p_key: key,
      p_window_seconds: ATTEMPT_WINDOW_SECONDS,
      p_max_attempts: max,
    });
    if (error) {
      console.error("Kunne ikke registrere innloggingsforsøk", error.message);
      return true;
    }
    return data !== false;
  } catch (error) {
    console.error("Kunne ikke registrere innloggingsforsøk", error);
    return true;
  }
}

export type AttemptLimits = Readonly<{ perAccount: number; perIp: number }>;

/**
 * Registrerer et forsøk og svarer om det er innenfor grensene. «Konto» er det
 * forsøket gjelder: e-posten ved innlogging, lenken på veiledersiden.
 */
export async function allowAttempt(
  action: string,
  account: string,
  limits: AttemptLimits = {
    perAccount: MAX_ATTEMPTS_PER_ACCOUNT,
    perIp: MAX_ATTEMPTS_PER_IP,
  },
): Promise<boolean> {
  const ip = clientIpFrom(await headers());
  const [accountAllowed, ipAllowed] = await Promise.all([
    register(attemptKey(`${action}:konto`, account), limits.perAccount),
    register(attemptKey(`${action}:ip`, ip), limits.perIp),
  ]);
  return accountAllowed && ipAllowed;
}
