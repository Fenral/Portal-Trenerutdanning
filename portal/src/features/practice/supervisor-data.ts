import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";

import { isLoginMailConfigured } from "@/features/access/accounts/login-mail";
import {
  buildInvitationToken,
  hashInvitationToken,
} from "@/features/access/invitations/token";
import { createNotificationTransportFromEnvironment } from "@/features/notifications/smtp-transport";
import { BRAND_NAME } from "@/lib/brand";

import {
  looksLikeSupervisorToken,
  supervisorLinkExpiry,
  supervisorMailText,
  type SupervisorStatus,
} from "./supervisor-link";

const DatabaseId = z
  .string()
  .trim()
  .regex(/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i);

const ConfirmationSchema = z.object({
  supervisorName: z.string(),
  logConfirmed: z.boolean(),
  sessionObserved: z.boolean(),
  observedEntryId: DatabaseId.nullable(),
  comment: z.string().nullable(),
  confirmedEntryCount: z.number().int().nonnegative(),
  confirmedMinutes: z.number().int().nonnegative(),
  confirmedAt: z.string(),
});

const StatusSchema = z.object({
  activeLink: z
    .object({
      supervisorName: z.string(),
      supervisorEmail: z.string(),
      createdAt: z.string(),
      expiresAt: z.string(),
      // Mangler før migrasjonen 20261220090000 er kjørt.
      submitsPractice: z.boolean().default(false),
    })
    .nullable(),
  signoffPending: z.boolean().default(false),
  confirmation: ConfirmationSchema.nullable(),
});

type PracticeRef = Readonly<{ enrollmentId: string; activityId: string }>;

function refArgs(ref: PracticeRef) {
  return {
    target_enrollment_id: DatabaseId.parse(ref.enrollmentId),
    target_activity_id: DatabaseId.parse(ref.activityId),
  };
}

/**
 * Lenke og siste bekreftelse. Gir null hvis funksjonen ikke finnes ennå
 * (migrasjonen er ikke kjørt) eller kallet feiler: praksissiden skal virke
 * som før uten veilederbekreftelse.
 */
export async function loadSupervisorStatus(
  client: SupabaseClient,
  ref: PracticeRef,
): Promise<SupervisorStatus | null> {
  try {
    const { data, error } = await client.rpc(
      "get_practice_supervisor_status",
      refArgs(ref),
    );
    if (error) return null;
    const parsed = StatusSchema.safeParse(data);
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

export async function saveSupervisor(
  client: SupabaseClient,
  input: PracticeRef & Readonly<{ fullName: string; email: string }>,
): Promise<void> {
  const { error } = await client.rpc("set_practice_supervisor", {
    ...refArgs(input),
    target_full_name: input.fullName,
    target_email: input.email,
  });
  if (error)
    throw new Error(`PRACTICE_SUPERVISOR_SAVE_FAILED:${error.message}`);
}

export type IssuedSupervisorLink = Readonly<{
  rawToken: string;
  supervisorName: string;
  supervisorEmail: string;
  studentName: string;
  expiresAt: string;
}>;

/**
 * Lager lenken med brukerens egen sesjon: databasen sjekker at det er
 * deltakeren selv eller kurslærer/administrator på kurset.
 *
 * Med submitsPractice er lenken «Send hele praksisen»: databasen sjekker at
 * praksisen kan sendes inn, låser loggen og sender den til kurslæreren når
 * veilederen bekrefter.
 */
export async function createSupervisorLink(
  client: SupabaseClient,
  ref: PracticeRef,
  options: Readonly<{ submitsPractice?: boolean; now?: Date }> = {},
): Promise<IssuedSupervisorLink> {
  const token = buildInvitationToken();
  const expiresAt = supervisorLinkExpiry(
    options.now ?? new Date(),
  ).toISOString();
  const rpc = options.submitsPractice
    ? "request_practice_signoff"
    : "create_practice_supervisor_link";
  const { data, error } = await client.rpc(rpc, {
    ...refArgs(ref),
    target_token_hash: token.tokenHash,
    target_expires_at: expiresAt,
  });
  if (error)
    throw new Error(`PRACTICE_SUPERVISOR_LINK_FAILED:${error.message}`);
  const parsed = z
    .object({
      supervisorName: z.string(),
      supervisorEmail: z.string(),
      studentName: z.string().nullable(),
    })
    .safeParse(data);
  if (!parsed.success) throw new Error("PRACTICE_SUPERVISOR_LINK_FAILED");
  return {
    rawToken: token.rawToken,
    supervisorName: parsed.data.supervisorName,
    supervisorEmail: parsed.data.supervisorEmail,
    studentName: parsed.data.studentName ?? "Deltakeren",
    expiresAt,
  };
}

export async function revokeSupervisorLink(
  client: SupabaseClient,
  ref: PracticeRef,
): Promise<void> {
  const { error } = await client.rpc(
    "revoke_practice_supervisor_link",
    refArgs(ref),
  );
  if (error) {
    throw new Error(`PRACTICE_SUPERVISOR_REVOKE_FAILED:${error.message}`);
  }
}

/**
 * Sender lenken når e-post er satt opp. Feiler sendingen, får brukeren lenken
 * på skjermen i stedet, som for personlige innloggingslenker.
 */
export async function mailSupervisorLink(
  input: Readonly<{
    supervisorName: string;
    supervisorEmail: string;
    studentName: string;
    url: string;
    expiresAt: string;
    submitsPractice?: boolean;
  }>,
): Promise<boolean> {
  if (!isLoginMailConfigured()) return false;
  try {
    await createNotificationTransportFromEnvironment().sendEmail({
      to: input.supervisorEmail,
      subject: input.submitsPractice
        ? `${input.studentName} har sendt deg praksisen – ${BRAND_NAME}`
        : `Bekreft praksis for ${input.studentName} – ${BRAND_NAME}`,
      text: supervisorMailText(input),
      correlationId: crypto.randomUUID(),
    });
    return true;
  } catch {
    return false;
  }
}

// ---------------------------------------------------------------------------
// Den offentlige veiledersiden. Disse kallene går med tjenestenøkkelen, og
// databasefunksjonene kan bare kalles av den.
// ---------------------------------------------------------------------------

const ViewEntrySchema = z.object({
  id: DatabaseId,
  occurredOn: z.string(),
  minutes: z.number().int().positive(),
  category: z.enum(["delivery", "planning"]),
  theme: z.string(),
  targetGroup: z.string().nullable(),
  requirementTitle: z.string().nullable(),
});

const ValidViewSchema = z.object({
  state: z.literal("valid"),
  supervisorName: z.string(),
  expiresAt: z.string(),
  studentName: z.string(),
  clubName: z.string().nullable(),
  level: z.number().int(),
  courseTitle: z.string(),
  activityTitle: z.string(),
  requiredMinutes: z.number().int().positive(),
  entries: z.array(ViewEntrySchema),
  confirmation: ConfirmationSchema.nullable(),
  submitsPractice: z.boolean().default(false),
});

export type SupervisorViewEntry = z.infer<typeof ViewEntrySchema>;
export type SupervisorView =
  | z.infer<typeof ValidViewSchema>
  | Readonly<{ state: "invalid" | "expired" | "revoked" }>;

export async function loadSupervisorView(
  adminClient: SupabaseClient,
  rawToken: string,
): Promise<SupervisorView> {
  if (!looksLikeSupervisorToken(rawToken)) return { state: "invalid" };
  const { data, error } = await adminClient.rpc(
    "get_practice_supervisor_view",
    { target_token_hash: hashInvitationToken(rawToken) },
  );
  if (error) throw new Error("PRACTICE_SUPERVISOR_VIEW_FAILED");
  const state = (data as { state?: unknown } | null)?.state;
  if (state === "expired" || state === "revoked") return { state };
  const parsed = ValidViewSchema.safeParse(data);
  return parsed.success ? parsed.data : { state: "invalid" };
}

export const SupervisorConfirmInput = z
  .object({
    supervisorName: z.string().trim().min(2).max(120),
    logConfirmed: z.boolean(),
    sessionObserved: z.boolean(),
    observedEntryId: DatabaseId.nullable(),
    comment: z.string().trim().max(2000),
  })
  .refine((value) => value.logConfirmed || value.sessionObserved, {
    message: "NOTHING_CONFIRMED",
  });

export type SupervisorConfirmValue = z.infer<typeof SupervisorConfirmInput>;

export async function confirmAsSupervisor(
  adminClient: SupabaseClient,
  rawToken: string,
  value: SupervisorConfirmValue,
): Promise<{ submitted: boolean }> {
  if (!looksLikeSupervisorToken(rawToken)) {
    throw new Error("PRACTICE_SUPERVISOR_LINK_INVALID");
  }
  const { data, error } = await adminClient.rpc(
    "confirm_practice_as_supervisor",
    {
      target_token_hash: hashInvitationToken(rawToken),
      target_supervisor_name: value.supervisorName,
      target_log_confirmed: value.logConfirmed,
      target_session_observed: value.sessionObserved,
      target_observed_entry_id: value.sessionObserved
        ? value.observedEntryId
        : null,
      target_comment: value.comment === "" ? null : value.comment,
    },
  );
  if (error) {
    throw new Error(`PRACTICE_SUPERVISOR_CONFIRM_FAILED:${error.message}`);
  }
  return {
    submitted: (data as { submitted?: unknown } | null)?.submitted === true,
  };
}
