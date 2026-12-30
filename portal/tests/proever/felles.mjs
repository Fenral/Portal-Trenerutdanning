// Felles for prøvene i denne mappa: innlogging uten passord, nettleser og
// deltakerne i den lokale databasen. Prøvene kjøres bare mot en lokal kopi.
import { createHmac } from "node:crypto";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { chromium } from "@playwright/test";
import { createServerClient } from "@supabase/ssr";
import { createClient } from "@supabase/supabase-js";

const here = dirname(fileURLToPath(import.meta.url));

function readEnv() {
  const env = { ...process.env };
  for (const name of [".env.development.local", ".env.local"]) {
    let text;
    try {
      text = readFileSync(join(here, "..", "..", name), "utf8");
    } catch {
      continue;
    }
    for (const line of text.split(/\r?\n/)) {
      const match = /^([A-Z0-9_]+)=(.*)$/.exec(line.trim());
      if (match && env[match[1]] === undefined) env[match[1]] = match[2];
    }
  }
  return env;
}

const env = readEnv();
export const BASE = env.PROVE_BASE_URL ?? "http://127.0.0.1:3100";
const SUPABASE_URL = env.NEXT_PUBLIC_SUPABASE_URL;
const PUBLISHABLE = env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
const SECRET = env.SUPABASE_SECRET_KEY;

if (!SUPABASE_URL || !/127\.0\.0\.1|localhost/.test(SUPABASE_URL)) {
  console.error(
    "Prøvene kjøres bare mot lokal Supabase. Fant: " +
      (SUPABASE_URL ?? "ingen"),
  );
  process.exit(2);
}

export const admin = createClient(SUPABASE_URL, SECRET, {
  auth: { persistSession: false, autoRefreshToken: false },
});

const JWT_SECRET =
  env.PROVE_JWT_SECRET ??
  "super-secret-jwt-token-with-at-least-32-characters-long";

let usersByEmail = null;
function userFor(email) {
  usersByEmail ??= (async () => {
    const users = new Map();
    for (let page = 1; ; page += 1) {
      const { data, error } = await admin.auth.admin.listUsers({
        page,
        perPage: 1000,
      });
      if (error) throw new Error(error.message);
      for (const user of data.users) users.set(user.email, user);
      if (data.users.length === 0) return users;
    }
  })();
  return usersByEmail.then((users) => users.get(email) ?? null);
}

const base64url = (value) => Buffer.from(value).toString("base64url");

/**
 * Informasjonskapslene en innlogget bruker ville hatt. Tokenet signeres her
 * med den lokale Supabase-nøkkelen, så prøven slipper innloggingsgrensen på
 * 30 per fem minutter. Virker derfor bare mot lokal Supabase.
 */
export async function sessionCookies(email) {
  const user = await userFor(email);
  if (!user) throw new Error("Ingen bruker for " + email);
  const now = Math.floor(Date.now() / 1000);
  const header = base64url(JSON.stringify({ alg: "HS256", typ: "JWT" }));
  const payload = base64url(
    JSON.stringify({
      iss: `${SUPABASE_URL}/auth/v1`,
      sub: user.id,
      aud: "authenticated",
      role: "authenticated",
      email: user.email,
      app_metadata: user.app_metadata,
      user_metadata: user.user_metadata,
      aal: "aal1",
      amr: [{ method: "password", timestamp: now }],
      is_anonymous: false,
      iat: now,
      exp: now + 3 * 60 * 60,
    }),
  );
  const signature = createHmac("sha256", JWT_SECRET)
    .update(`${header}.${payload}`)
    .digest("base64url");
  const session = {
    access_token: `${header}.${payload}.${signature}`,
    token_type: "bearer",
    expires_in: 3 * 60 * 60,
    expires_at: now + 3 * 60 * 60,
    refresh_token: "prove",
    user,
  };
  const jar = new Map();
  const client = createServerClient(SUPABASE_URL, PUBLISHABLE, {
    cookies: {
      getAll: () => [...jar].map(([name, value]) => ({ name, value })),
      setAll: (cookies) => {
        for (const cookie of cookies) jar.set(cookie.name, cookie.value);
      },
    },
  });
  await client.auth.setSession(session).catch(() => {});
  if (jar.size === 0) {
    // setSession vil hente brukeren på nytt; skriv kapselen direkte.
    const ref = new URL(SUPABASE_URL).hostname.split(".")[0];
    jar.set(
      `sb-${ref}-auth-token`,
      "base64-" + base64url(JSON.stringify(session)),
    );
  }
  const { hostname } = new URL(BASE);
  return [...jar]
    .filter(([, value]) => value)
    .map(([name, value]) => ({
      name,
      value,
      domain: hostname,
      path: "/",
      httpOnly: false,
      secure: false,
      sameSite: "Lax",
    }));
}

export async function launch() {
  const executablePath = env.PROVE_CHROMIUM ?? "/opt/pw-browsers/chromium";
  try {
    return await chromium.launch({ executablePath });
  } catch {
    return chromium.launch();
  }
}

export const VIEWPORTS = {
  pc: { width: 1440, height: 900 },
  mobil: { width: 390, height: 844 },
};

/** En innlogget fane. Velkomstguide og sidetips regnes som sett. */
export async function contextFor(browser, email, mode = "pc", phase = null) {
  const context = await browser.newContext({
    viewport: VIEWPORTS[mode],
    locale: "nb-NO",
    timezoneId: "Europe/Oslo",
    hasTouch: mode === "mobil",
    isMobile: mode === "mobil",
  });
  const cookies = await sessionCookies(email);
  if (phase) {
    cookies.push({
      name: "demo-fase",
      value: phase,
      domain: new URL(BASE).hostname,
      path: "/",
      httpOnly: false,
      secure: false,
      sameSite: "Lax",
    });
  }
  await context.addCookies(cookies);
  await context.addInitScript(() => {
    const original = Storage.prototype.getItem;
    Storage.prototype.getItem = function getItem(key) {
      if (
        typeof key === "string" &&
        (key.startsWith("trenerportal:velkomstguide") ||
          key.startsWith("trenerportal:sidetips"))
      ) {
        return "1";
      }
      return original.call(this, key);
    };
  });
  return context;
}

/**
 * Alle påmeldinger i den lokale databasen, med e-post til innlogging, nivå og
 * en kurslærer på kurset. `proveOnly` gir bare de 189 oppdiktede.
 */
export async function loadParticipants() {
  const [enrollments, profiles, runs, templates, roles, paths] =
    await Promise.all([
      all("enrollments", "id,course_run_id,profile_id,status"),
      all("profiles", "id,display_name,normalized_email"),
      all("course_runs", "id,title,template_id,status"),
      all("course_templates", "id,level"),
      all("role_assignments", "profile_id,role,course_run_id,revoked_at"),
      all("learning_paths", "course_run_id,status"),
    ]);
  const published = new Set(
    paths
      .filter((row) => row.status === "published")
      .map((row) => row.course_run_id),
  );
  const profileById = new Map(profiles.map((row) => [row.id, row]));
  const runById = new Map(runs.map((row) => [row.id, row]));
  const levelByTemplate = new Map(templates.map((row) => [row.id, row.level]));
  const teacherByRun = new Map();
  for (const role of roles) {
    if (role.revoked_at || !role.course_run_id) continue;
    if (role.role !== "course_lead" && role.role !== "course_teacher") continue;
    const email = profileById.get(role.profile_id)?.normalized_email;
    if (email && !teacherByRun.has(role.course_run_id)) {
      teacherByRun.set(role.course_run_id, email);
    }
  }
  const perProfile = new Map();
  for (const row of enrollments) {
    if (row.status !== "active" && row.status !== "completed") continue;
    perProfile.set(row.profile_id, (perProfile.get(row.profile_id) ?? 0) + 1);
  }
  return enrollments
    .filter((row) => row.status === "active" || row.status === "completed")
    .map((row) => {
      const profile = profileById.get(row.profile_id);
      const run = runById.get(row.course_run_id);
      return {
        enrollmentId: row.id,
        runId: row.course_run_id,
        runTitle: run?.title ?? "",
        runStatus: run?.status ?? "",
        level: levelByTemplate.get(run?.template_id) ?? null,
        status: row.status,
        // Uten publisert læringsløp har ingen av rollene noe å vise.
        published: published.has(row.course_run_id),
        name: profile?.display_name ?? "",
        email: profile?.normalized_email ?? "",
        prove: (run?.title ?? "").startsWith("Prøve"),
        courses: perProfile.get(row.profile_id) ?? 1,
        teacherEmail: teacherByRun.get(row.course_run_id) ?? null,
      };
    })
    .filter((row) => row.email)
    .sort((left, right) => left.name.localeCompare(right.name, "nb"));
}

async function all(table, columns) {
  const rows = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await admin
      .from(table)
      .select(columns)
      .range(from, from + 999);
    if (error) throw new Error(`${table}: ${error.message}`);
    rows.push(...data);
    if (data.length < 1000) return rows;
  }
}

/** Kjør `work` for hvert element, `width` om gangen. */
export async function pool(items, width, work) {
  const queue = [...items];
  let done = 0;
  await Promise.all(
    Array.from({ length: Math.min(width, queue.length) }, async () => {
      while (queue.length > 0) {
        const item = queue.shift();
        await work(item);
        done += 1;
        if (done % 20 === 0) console.error(`  ${done} av ${items.length}`);
      }
    }),
  );
}

export function argument(name, fallback = null) {
  const prefix = `--${name}=`;
  const hit = process.argv.find((value) => value.startsWith(prefix));
  if (hit) return hit.slice(prefix.length);
  return process.argv.includes(`--${name}`) ? "1" : fallback;
}

export const ADMIN_EMAIL = "admin.demo@nivaa.invalid";
