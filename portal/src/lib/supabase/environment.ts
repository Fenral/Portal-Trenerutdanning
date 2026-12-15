function requireEnvironmentValue(name: string): string {
  const value = process.env[name];

  if (!value) {
    throw new Error(`Missing required environment variable: ${name}`);
  }

  return value;
}

export function getSupabasePublicEnvironment() {
  return {
    url: requireEnvironmentValue("NEXT_PUBLIC_SUPABASE_URL"),
    publishableKey: requireEnvironmentValue(
      "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY",
    ),
  } as const;
}

export function getSupabaseSecretKey(): string {
  return requireEnvironmentValue("SUPABASE_SECRET_KEY");
}

export function getApplicationUrl(): string {
  return requireEnvironmentValue("NEXT_PUBLIC_APP_URL");
}

export function isE2ETestMode(): boolean {
  return (
    process.env.NODE_ENV !== "production" &&
    process.env.E2E_TEST_MODE === "true"
  );
}

export function isDemoMode(): boolean {
  return isE2ETestMode() || process.env.DEMO_MODE === "true";
}

export function getE2EDemoPassword(): string {
  return requireEnvironmentValue("E2E_DEMO_PASSWORD");
}

/**
 * Supabase-prosjekter demo-modus har lov til å peke på. Demo-modus åpner
 * rollebytte uten innlogging (`/test-login`), så den må aldri kunne slås på
 * mot et prosjekt med ekte persondata — en feilsatt miljøvariabel skal stoppe
 * oppstart, ikke gi stille tilgang.
 */
const DEMO_PROJECT_ALLOWLIST: readonly string[] = [
  // Hosted demo (kun fiktive data).
  "oodtupnybrareimlzwgd",
  // «trenerutdanningen»: demodatabase fram til lansering (kun fiktive data,
  // avklart med produkteier 15.12.2026). MÅ fjernes herfra før ekte
  // persondata legges inn, og DEMO_MODE skrus av i samme omgang.
  "ldhzwnpkejbnurzubpsh",
];

const LOCAL_HOSTNAMES: ReadonlySet<string> = new Set([
  "127.0.0.1",
  "localhost",
  "[::1]",
  "::1",
]);

/**
 * Prefiksmatching på hele URL-strengen holder ikke: `https://localhost.angriper.no`
 * og `https://<ref>.supabase.co.angriper.no` starter begge riktig. Vi parser
 * derfor URL-en og sammenligner hele vertsnavnet.
 */
function supabaseHost(url: string): URL | null {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return null;
  }

  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return null;
  // Userinfo kan skjule den virkelige verten for et menneske som leser loggen.
  if (parsed.username !== "" || parsed.password !== "") return null;

  return parsed;
}

function isLocalSupabaseUrl(parsed: URL): boolean {
  return LOCAL_HOSTNAMES.has(parsed.hostname.toLowerCase());
}

function supabaseProjectRef(parsed: URL): string | null {
  const match = /^([a-z0-9-]+)\.supabase\.(co|in)$/i.exec(parsed.hostname);
  return match ? match[1].toLowerCase() : null;
}

/**
 * Kastes ved oppstart når demo-modus peker på et prosjekt som ikke er
 * eksplisitt allowlistet. Lokale Supabase-instanser er alltid tillatt.
 */
export function assertDemoModeTarget(): void {
  if (!isDemoMode()) return;

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!url) {
    throw new Error(
      "DEMO_MODE er på, men NEXT_PUBLIC_SUPABASE_URL mangler — kan ikke verifisere at målet er et demoprosjekt.",
    );
  }

  const parsed = supabaseHost(url);
  if (!parsed) {
    throw new Error(
      `DEMO_MODE er på, men NEXT_PUBLIC_SUPABASE_URL (${url}) er ikke en gyldig http(s)-URL uten userinfo.`,
    );
  }

  if (isLocalSupabaseUrl(parsed)) return;

  const ref = supabaseProjectRef(parsed);
  if (ref && DEMO_PROJECT_ALLOWLIST.includes(ref)) return;

  throw new Error(
    `DEMO_MODE er på mot et Supabase-prosjekt som ikke er allowlistet (${parsed.hostname}). ` +
      "Demo-modus gir rollebytte uten innlogging og kan bare brukes mot demoprosjekter.",
  );
}
