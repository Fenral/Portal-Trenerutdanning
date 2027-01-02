import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";

import { randomBytes } from "node:crypto";

import { ALREADY_ACTIVE_ERROR } from "@/features/courses/one-course";
import {
  parseLevelBeforePortal,
  previousLevelForCourse,
  profilesWithLevel,
  type PreviousLevel,
} from "@/features/courses/previous-level";
import { buildInvitationToken } from "@/features/access/invitations/token";

/**
 * Brukeradministrasjon for utdanningsansvarlig. Alt her kjører med
 * tjenestenøkkelen og MÅ derfor bare kalles etter at innlogget bruker er
 * bekreftet som administrator (se `requireAdministratorActor`).
 *
 * Ingen passord deles ut. Personen får en personlig lenke som virker én gang
 * og lager passordet sitt selv. Portalen lagrer bare en hash av lenkens kode.
 */

export type AccountRole = "student" | "course_teacher" | "administrator";

export type IssuedCredential = Readonly<{
  profileId: string;
  displayName: string;
  email: string;
  /** Koden i den personlige lenken. Vises én gang, lagres bare som hash. */
  loginToken: string;
  expiresAt: string;
  /** true = ny innlogging, false = ny lenke til eksisterende innlogging. */
  created: boolean;
  /** Satt når lenka er forsøkt sendt på e-post. */
  emailed?: boolean;
}>;

export type AccountErrorCode =
  | "INVALID_INPUT"
  | "COURSE_REQUIRED"
  | "COURSE_NOT_FOUND"
  | "PROFILE_NOT_FOUND"
  | "EMAIL_HAS_UNLINKED_LOGIN"
  | "EMAIL_IN_USE"
  | "SELF_DEACTIVATION"
  | "ENROLLMENT_WITHDRAWN"
  | "ENROLLMENT_ALREADY_ACTIVE"
  | "FAILED";

export class AccountError extends Error {
  constructor(readonly code: AccountErrorCode) {
    super(code);
    this.name = "AccountError";
  }
}

export const personInputSchema = z.object({
  displayName: z.string().trim().min(2).max(120),
  email: z
    .string()
    .trim()
    .toLowerCase()
    .min(3)
    .max(254)
    .regex(/^[^\s@]+@[^\s@]+\.[^\s@]+$/),
  clubName: z.string().trim().max(120).optional(),
  phone: z.string().trim().max(40).optional(),
  role: z.enum(["student", "course_teacher", "administrator"]),
  // z.guid, ikke z.uuid: faste ID-er i databasen har ikke gyldige versjonsbiter.
  courseRunId: z.guid().optional(),
});

export type PersonInput = z.infer<typeof personInputSchema>;

type Actor = Readonly<{ profileId: string; userId: string }>;

function fail(code: AccountErrorCode): never {
  throw new AccountError(code);
}

async function audit(
  adminClient: SupabaseClient,
  actor: Actor,
  action: string,
  entityType: string,
  entityId: string,
  afterData: Record<string, unknown>,
): Promise<void> {
  // Revisjonssporet skal aldri inneholde passord, bare hva som ble gjort.
  const { error } = await adminClient.from("audit_events").insert({
    actor_profile_id: actor.profileId,
    action,
    entity_type: entityType,
    entity_id: entityId,
    after_data: afterData,
  });
  if (error) fail("FAILED");
}

async function findOrCreateProfile(
  adminClient: SupabaseClient,
  input: PersonInput,
): Promise<{ id: string; displayName: string; created: boolean }> {
  const existing = await adminClient
    .from("profiles")
    .select("id,display_name")
    .eq("normalized_email", input.email)
    .maybeSingle();
  if (existing.error) fail("FAILED");
  if (existing.data) {
    return {
      id: existing.data.id,
      displayName: existing.data.display_name,
      created: false,
    };
  }

  const inserted = await adminClient
    .from("profiles")
    .insert({
      display_name: input.displayName,
      normalized_email: input.email,
      club_name: input.clubName || null,
      phone: input.phone || null,
    })
    .select("id,display_name")
    .single();
  if (inserted.error || !inserted.data) fail("FAILED");

  return {
    id: inserted.data.id,
    displayName: inserted.data.display_name,
    created: true,
  };
}

async function assertCourseRunExists(
  adminClient: SupabaseClient,
  courseRunId: string,
): Promise<void> {
  const run = await adminClient
    .from("course_runs")
    .select("id")
    .eq("id", courseRunId)
    .maybeSingle();
  if (run.error) fail("FAILED");
  if (!run.data) fail("COURSE_NOT_FOUND");
}

async function grantRole(
  adminClient: SupabaseClient,
  actor: Actor,
  profileId: string,
  role: "course_teacher" | "administrator",
  courseRunId: string | null,
): Promise<void> {
  let query = adminClient
    .from("role_assignments")
    .select("id")
    .eq("profile_id", profileId)
    .eq("role", role)
    .is("revoked_at", null)
    .limit(1);
  query = courseRunId
    ? query.eq("course_run_id", courseRunId)
    : query.is("course_run_id", null).is("course_template_id", null);

  const existing = await query;
  if (existing.error) fail("FAILED");
  if ((existing.data ?? []).length > 0) return;

  const inserted = await adminClient
    .from("role_assignments")
    .insert({
      profile_id: profileId,
      role,
      course_run_id: courseRunId,
      granted_by: actor.profileId,
    })
    .select("id")
    .single();
  if (inserted.error || !inserted.data) fail("FAILED");

  await audit(
    adminClient,
    actor,
    "role.granted",
    "role_assignment",
    inserted.data.id,
    { profileId, role, courseRunId },
  );
}

async function enroll(
  adminClient: SupabaseClient,
  actor: Actor,
  profileId: string,
  courseRunId: string,
): Promise<void> {
  const existing = await adminClient
    .from("enrollments")
    .select("id,status")
    .eq("profile_id", profileId)
    .eq("course_run_id", courseRunId)
    .maybeSingle();
  if (existing.error) fail("FAILED");
  // En trukket deltaker gjenåpnes på kurssiden (med begrunnelse og logg),
  // ikke stille herfra.
  if (existing.data?.status === "withdrawn") fail("ENROLLMENT_WITHDRAWN");
  if (existing.data) return;

  const inserted = await adminClient
    .from("enrollments")
    .insert({
      profile_id: profileId,
      course_run_id: courseRunId,
      status: "active",
    })
    .select("id")
    .single();
  if (inserted.error?.message === ALREADY_ACTIVE_ERROR) {
    fail("ENROLLMENT_ALREADY_ACTIVE");
  }
  if (inserted.error || !inserted.data) fail("FAILED");

  await audit(
    adminClient,
    actor,
    "enrollment.created",
    "enrollment",
    inserted.data.id,
    { profileId, courseRunId },
  );
}

/** Et varsel skal aldri få en påmelding som alt er lagret, til å se feilet ut. */
async function levelMissingFor(
  adminClient: SupabaseClient,
  profileId: string,
  courseRunId: string,
): Promise<PreviousLevel | null> {
  try {
    const level = await previousLevelForCourse(adminClient, courseRunId);
    if (level === null) return null;
    const qualified = await profilesWithLevel(adminClient, [profileId], level);
    return qualified.has(profileId) ? null : level;
  } catch {
    return null;
  }
}

/**
 * Oppretter personen (eller finner den på e-post) og legger til rollen.
 * Finnes e-posten fra før, beholdes navn og kontaktinfo som de er.
 */
export async function addPerson(
  adminClient: SupabaseClient,
  actor: Actor,
  rawInput: unknown,
): Promise<{
  profileId: string;
  displayName: string;
  email: string;
  createdProfile: boolean;
  /** Meldt på uten diplom fra dette nivået. Bare et varsel. */
  missingLevel: PreviousLevel | null;
}> {
  const parsed = personInputSchema.safeParse(rawInput);
  if (!parsed.success) fail("INVALID_INPUT");
  const input = parsed.data;

  // En kurslærer kan legges inn før kurset finnes, og velges som kursleder
  // når kurset opprettes. En deltaker hører alltid til et kurs.
  if (input.role === "student" && !input.courseRunId) {
    fail("COURSE_REQUIRED");
  }
  if (input.courseRunId) {
    await assertCourseRunExists(adminClient, input.courseRunId);
  }

  const profile = await findOrCreateProfile(adminClient, input);
  if (profile.created) {
    await audit(adminClient, actor, "person.created", "profile", profile.id, {
      role: input.role,
    });
  }

  let missingLevel: PreviousLevel | null = null;
  if (input.role === "administrator") {
    await grantRole(adminClient, actor, profile.id, "administrator", null);
  } else if (input.role === "course_teacher") {
    if (input.courseRunId)
      await grantRole(
        adminClient,
        actor,
        profile.id,
        "course_teacher",
        input.courseRunId,
      );
  } else {
    await enroll(adminClient, actor, profile.id, input.courseRunId!);
    missingLevel = await levelMissingFor(
      adminClient,
      profile.id,
      input.courseRunId!,
    );
  }

  return {
    profileId: profile.id,
    displayName: profile.displayName,
    email: input.email,
    createdProfile: profile.created,
    missingLevel,
  };
}

const personDetailsSchema = personInputSchema
  .pick({ displayName: true, email: true, clubName: true })
  .extend({
    profileId: z.guid(),
    levelBeforePortal: z.enum(["", "1", "2"]),
  });

/** Innloggingen som gjelder: etter en sammenslåing kan en person ha flere. */
async function currentAccount(
  adminClient: SupabaseClient,
  profileId: string,
): Promise<Readonly<{ user_id: string; normalized_email: string }> | null> {
  const account = await adminClient
    .from("user_accounts")
    .select("user_id,normalized_email")
    .eq("profile_id", profileId)
    .order("is_active", { ascending: false })
    .order("linked_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (account.error) fail("FAILED");
  return account.data;
}

/**
 * Retter navn, e-post, klubb og nivået som er fullført før portalen. E-posten er også brukernavnet, så en ny
 * adresse flytter innloggingen med seg. Passordet er det samme.
 */
export async function updatePerson(
  adminClient: SupabaseClient,
  actor: Actor,
  rawInput: unknown,
): Promise<Readonly<{ displayName: string; loginEmail: string | null }>> {
  const parsed = personDetailsSchema.safeParse(rawInput);
  if (!parsed.success) fail("INVALID_INPUT");
  const { profileId, displayName, email } = parsed.data;
  const clubName = parsed.data.clubName || null;
  const levelBeforePortal = parseLevelBeforePortal(
    parsed.data.levelBeforePortal,
  );
  if (email.endsWith("@anonymisert.invalid")) fail("INVALID_INPUT");

  const profile = await adminClient
    .from("profiles")
    .select("display_name,normalized_email,club_name,level_before_portal")
    .eq("id", profileId)
    .maybeSingle();
  if (profile.error) fail("FAILED");
  if (
    !profile.data ||
    profile.data.normalized_email.endsWith("@anonymisert.invalid")
  ) {
    fail("PROFILE_NOT_FOUND");
  }
  const previous = profile.data;

  // Bare feltnavnene logges: revisjonssporet anonymiseres ikke med personen.
  const changed = [
    previous.display_name === displayName ? null : "navn",
    previous.normalized_email === email ? null : "e-post",
    previous.club_name === clubName ? null : "klubb",
    previous.level_before_portal === levelBeforePortal
      ? null
      : "fullført før portalen",
  ].filter((field) => field !== null);
  if (changed.length === 0) return { displayName, loginEmail: null };

  let moved: Readonly<{ user_id: string; normalized_email: string }> | null =
    null;
  if (previous.normalized_email !== email) {
    const taken = await adminClient
      .from("profiles")
      .select("id")
      .eq("normalized_email", email)
      .maybeSingle();
    if (taken.error) fail("FAILED");
    if (taken.data) fail("EMAIL_IN_USE");

    const account = await currentAccount(adminClient, profileId);
    if (account && account.normalized_email !== email) {
      const login = await adminClient.auth.admin.updateUserById(
        account.user_id,
        { email, email_confirm: true },
      );
      if (login.error) {
        fail(
          login.error.code === "email_exists"
            ? "EMAIL_HAS_UNLINKED_LOGIN"
            : "FAILED",
        );
      }
      moved = account;
    }
  }

  const undoLogin = async (): Promise<never> => {
    if (moved) {
      await adminClient.auth.admin.updateUserById(moved.user_id, {
        email: moved.normalized_email,
        email_confirm: true,
      });
      await adminClient
        .from("user_accounts")
        .update({ normalized_email: moved.normalized_email })
        .eq("user_id", moved.user_id);
    }
    return fail("FAILED");
  };

  if (moved) {
    const linked = await adminClient
      .from("user_accounts")
      .update({ normalized_email: email })
      .eq("user_id", moved.user_id);
    if (linked.error) await undoLogin();
  }

  const saved = await adminClient
    .from("profiles")
    .update({
      display_name: displayName,
      normalized_email: email,
      club_name: clubName,
      level_before_portal: levelBeforePortal,
      updated_at: new Date().toISOString(),
    })
    .eq("id", profileId);
  if (saved.error) await undoLogin();

  await audit(adminClient, actor, "person.updated", "profile", profileId, {
    changed,
  });
  return { displayName, loginEmail: moved ? email : null };
}

export const LOGIN_LINK_DAYS = 14;

/** Et passord ingen kjenner: kontoen kan bare åpnes med den personlige lenken. */
function unknownPassword(): string {
  return randomBytes(36).toString("base64url");
}

async function createLoginLink(
  adminClient: SupabaseClient,
  actor: Actor,
  profileId: string,
  userId: string,
  keepOlderLinks: boolean,
): Promise<{ loginToken: string; expiresAt: string }> {
  if (!keepOlderLinks) {
    // Eldre, ubrukte lenker til samme person skal ikke lenger virke.
    const cleared = await adminClient
      .from("login_links")
      .delete()
      .eq("profile_id", profileId)
      .is("used_at", null);
    if (cleared.error) fail("FAILED");
  }

  const token = buildInvitationToken();
  const expiresAt = new Date(
    Date.now() + LOGIN_LINK_DAYS * 24 * 60 * 60 * 1000,
  ).toISOString();
  const inserted = await adminClient.from("login_links").insert({
    profile_id: profileId,
    user_id: userId,
    token_hash: token.tokenHash,
    created_by: actor.profileId,
    expires_at: expiresAt,
  });
  if (inserted.error) fail("FAILED");

  return { loginToken: token.rawToken, expiresAt };
}

/**
 * Lager innlogging for en person og en personlig lenke der de velger passord.
 * Har personen innlogging fra før, slutter det gamle passordet å virke.
 *
 * `keepOlderLinks` er for dem som aldri har logget inn: en lenke som alt er
 * delt ut, skal virke selv om e-postkøen prøver igjen. Brukes én av lenkene,
 * slettes de andre (redeemLoginLink).
 */
export async function issueLogin(
  adminClient: SupabaseClient,
  actor: Actor,
  profileId: string,
  { keepOlderLinks = false }: Readonly<{ keepOlderLinks?: boolean }> = {},
): Promise<IssuedCredential> {
  const profile = await adminClient
    .from("profiles")
    .select("id,display_name,normalized_email")
    .eq("id", profileId)
    .maybeSingle();
  if (profile.error) fail("FAILED");
  if (
    !profile.data ||
    profile.data.normalized_email.endsWith("@anonymisert.invalid")
  ) {
    fail("PROFILE_NOT_FOUND");
  }

  const account = await currentAccount(adminClient, profileId);

  const email = profile.data.normalized_email;

  if (account) {
    const updated = await adminClient.auth.admin.updateUserById(
      account.user_id,
      {
        password: unknownPassword(),
        app_metadata: { must_change_password: true },
      },
    );
    if (updated.error) fail("FAILED");
    const link = await createLoginLink(
      adminClient,
      actor,
      profileId,
      account.user_id,
      keepOlderLinks,
    );

    await audit(
      adminClient,
      actor,
      "account.password_reset",
      "profile",
      profileId,
      {},
    );
    return {
      profileId,
      displayName: profile.data.display_name,
      email: account.normalized_email,
      ...link,
      created: false,
    };
  }

  const created = await adminClient.auth.admin.createUser({
    email,
    password: unknownPassword(),
    email_confirm: true,
    app_metadata: { must_change_password: true },
    user_metadata: { full_name: profile.data.display_name },
  });
  if (created.error || !created.data.user) {
    if (created.error?.code === "email_exists")
      fail("EMAIL_HAS_UNLINKED_LOGIN");
    fail("FAILED");
  }

  const linked = await adminClient.from("user_accounts").insert({
    user_id: created.data.user.id,
    profile_id: profileId,
    normalized_email: email,
    is_active: true,
  });
  if (linked.error) {
    // Ikke la en innlogging uten person bli liggende igjen.
    await adminClient.auth.admin.deleteUser(created.data.user.id);
    fail("FAILED");
  }

  const link = await createLoginLink(
    adminClient,
    actor,
    profileId,
    created.data.user.id,
    keepOlderLinks,
  );

  await audit(adminClient, actor, "account.created", "profile", profileId, {});
  return {
    profileId,
    displayName: profile.data.display_name,
    email,
    ...link,
    created: true,
  };
}

/** Sperrer eller gjenåpner innloggingen. Data og historikk beholdes. */
export async function setLoginActive(
  adminClient: SupabaseClient,
  actor: Actor,
  profileId: string,
  active: boolean,
): Promise<void> {
  if (!active && profileId === actor.profileId) fail("SELF_DEACTIVATION");

  const accounts = await adminClient
    .from("user_accounts")
    .select("user_id")
    .eq("profile_id", profileId);
  if (accounts.error) fail("FAILED");
  if ((accounts.data ?? []).length === 0) fail("PROFILE_NOT_FOUND");

  // Alle innloggingene til personen, ikke bare én.
  for (const account of accounts.data ?? []) {
    const banned = await adminClient.auth.admin.updateUserById(
      account.user_id,
      { ban_duration: active ? "none" : "876000h" },
    );
    if (banned.error) fail("FAILED");
  }

  const updated = await adminClient
    .from("user_accounts")
    .update({ is_active: active })
    .eq("profile_id", profileId);
  if (updated.error) fail("FAILED");

  await audit(
    adminClient,
    actor,
    active ? "account.reactivated" : "account.deactivated",
    "profile",
    profileId,
    {},
  );
}

type AccountState = Readonly<{
  profile_id: string;
  user_id: string;
  is_active: boolean;
}>;

/** Har noen av kontoene vært brukt? */
export async function hasSignedIn(
  adminClient: SupabaseClient,
  userIds: readonly string[],
): Promise<boolean> {
  for (const userId of userIds) {
    const { data, error } = await adminClient.auth.admin.getUserById(userId);
    if (error) fail("FAILED");
    if (data.user?.last_sign_in_at) return true;
  }
  return false;
}

/**
 * Deltakerne og kurslærerne på et kurs som aldri har logget inn. Kontoen kan
 * være laget av velkomst-e-posten uten at e-posten kom fram, så det er ikke
 * nok å se om den finnes. Den som er sperret, er ikke med.
 */
export async function profilesNeverSignedIn(
  adminClient: SupabaseClient,
  courseRunId: string,
): Promise<string[]> {
  const [enrollments, roles] = await Promise.all([
    adminClient
      .from("enrollments")
      .select("profile_id")
      .eq("course_run_id", courseRunId)
      .neq("status", "withdrawn"),
    adminClient
      .from("role_assignments")
      .select("profile_id")
      .eq("course_run_id", courseRunId)
      .is("revoked_at", null),
  ]);
  if (enrollments.error || roles.error) fail("FAILED");

  const profileIds = [
    ...new Set(
      [...(enrollments.data ?? []), ...(roles.data ?? [])].map(
        (row) => row.profile_id as string,
      ),
    ),
  ];
  if (profileIds.length === 0) return [];

  const accountsByProfile = new Map<string, AccountState[]>();
  for (let start = 0; start < profileIds.length; start += 100) {
    const accounts = await adminClient
      .from("user_accounts")
      .select("profile_id,user_id,is_active")
      .in("profile_id", profileIds.slice(start, start + 100));
    if (accounts.error) fail("FAILED");
    for (const row of (accounts.data ?? []) as AccountState[]) {
      accountsByProfile.set(row.profile_id, [
        ...(accountsByProfile.get(row.profile_id) ?? []),
        row,
      ]);
    }
  }

  const result: string[] = [];
  for (let start = 0; start < profileIds.length; start += 10) {
    const batch = profileIds.slice(start, start + 10);
    const needsLink = await Promise.all(
      batch.map(async (id) => {
        const accounts = accountsByProfile.get(id) ?? [];
        if (accounts.length === 0) return true;
        const active = accounts.filter((account) => account.is_active);
        if (active.length === 0) return false;
        return !(await hasSignedIn(
          adminClient,
          active.map((account) => account.user_id),
        ));
      }),
    );
    result.push(...batch.filter((_, index) => needsLink[index]));
  }
  return result;
}
