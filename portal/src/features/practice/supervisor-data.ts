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
} from "./supervisor-link";

const DatabaseId = z
  .string()
  .trim()
  .regex(/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i);

type PracticeRef = Readonly<{ enrollmentId: string; activityId: string }>;

function refArgs(ref: PracticeRef) {
  return {
    target_enrollment_id: DatabaseId.parse(ref.enrollmentId),
    target_activity_id: DatabaseId.parse(ref.activityId),
  };
}

/**
 * Lagrer mentoren. Lå praksisen hos en annen mentor, er den lenken sperret, og
 * svaret er innsendingen den nye skal ha.
 */
export async function saveSupervisor(
  client: SupabaseClient,
  input: PracticeRef & Readonly<{ fullName: string; email: string }>,
): Promise<PracticeSignoff | null> {
  const { data, error } = await client.rpc("set_practice_supervisor", {
    ...refArgs(input),
    target_full_name: input.fullName,
    target_email: input.email,
  });
  if (error)
    throw new Error(`PRACTICE_SUPERVISOR_SAVE_FAILED:${error.message}`);
  return data === null ? null : parseSignoff(data);
}

export type PracticeSignoff = Readonly<{
  linkId: string;
  supervisorName: string;
  supervisorEmail: string;
  studentName: string;
  expiresAt: string;
  /** Praksisen lå alt hos mentoren; dette er en ny e-post. */
  resent: boolean;
}>;

function parseSignoff(data: unknown): PracticeSignoff {
  const parsed = z
    .object({
      linkId: DatabaseId,
      supervisorName: z.string(),
      supervisorEmail: z.string(),
      studentName: z.string().nullable(),
      expiresAt: z.string(),
      resent: z.boolean(),
    })
    .safeParse(data);
  if (!parsed.success) throw new Error("PRACTICE_SUPERVISOR_LINK_FAILED");
  return {
    ...parsed.data,
    studentName: parsed.data.studentName ?? "Deltakeren",
  };
}

/**
 * Sender praksisen til mentoren, med deltakerens egen sesjon. Databasen sjekker
 * at alt er ferdig og låser loggen. Lenken får en kode ingen kjenner, og
 * activateSupervisorLink setter den ekte: da får deltakeren aldri tak i den.
 */
export async function requestPracticeSignoff(
  client: SupabaseClient,
  ref: PracticeRef,
  now: Date = new Date(),
): Promise<PracticeSignoff> {
  const { data, error } = await client.rpc("request_practice_signoff", {
    ...refArgs(ref),
    target_expires_at: supervisorLinkExpiry(now).toISOString(),
  });
  if (error)
    throw new Error(`PRACTICE_SUPERVISOR_LINK_FAILED:${error.message}`);
  return parseSignoff(data);
}

export function newSupervisorToken() {
  return buildInvitationToken();
}

/** Gjør lenken gyldig. Krever tjenestenøkkelen. */
export async function activateSupervisorLink(
  adminClient: SupabaseClient,
  linkId: string,
  tokenHash: string,
): Promise<void> {
  const { error } = await adminClient.rpc("set_practice_link_token", {
    target_link_id: linkId,
    target_token_hash: tokenHash,
  });
  if (error)
    throw new Error(`PRACTICE_SUPERVISOR_LINK_FAILED:${error.message}`);
}

/** Administrator godkjenner eller underkjenner praksisen selv. */
export async function decidePractice(
  client: SupabaseClient,
  input: PracticeRef & Readonly<{ approved: boolean; comment: string }>,
): Promise<void> {
  const { error } = await client.rpc("decide_practice_as_administrator", {
    ...refArgs(input),
    target_approved: input.approved,
    target_comment: input.comment.slice(0, 4000) || null,
  });
  if (error) throw new Error(`PRACTICE_DECISION_FAILED:${error.message}`);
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

/** Sender lenken til mentoren. False når e-posten ikke ble sendt. */
export async function mailSupervisorLink(
  input: Readonly<{
    supervisorName: string;
    supervisorEmail: string;
    studentName: string;
    url: string;
    expiresAt: string;
  }>,
): Promise<boolean> {
  if (!isLoginMailConfigured()) return false;
  try {
    await createNotificationTransportFromEnvironment().sendEmail({
      to: input.supervisorEmail,
      subject: `Godkjenn praksisen til ${input.studentName} – ${BRAND_NAME}`,
      text: supervisorMailText(input),
      correlationId: crypto.randomUUID(),
    });
    return true;
  } catch {
    return false;
  }
}

// ---------------------------------------------------------------------------
// Den åpne mentorsiden. Disse kallene går med tjenestenøkkelen, og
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
  plan: z.string().nullable(),
  evaluation: z.string().nullable(),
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
  /** Svaret på denne lenken, når mentoren har svart. */
  answer: z.enum(["approved", "declined"]).nullable(),
  /** Det mentoren skrev sist, da praksisen ikke ble godkjent. */
  previousComment: z.string().nullable(),
  /** Deltakerens kommentarer til arbeidskravene. */
  requirements: z.array(z.object({ title: z.string(), note: z.string() })),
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

export const MentorAnswerInput = z
  .object({
    mentorName: z.string().trim().min(2).max(120),
    approved: z.boolean(),
    comment: z.string().trim().max(2000),
  })
  .refine((value) => value.approved || value.comment.length >= 2, {
    message: "COMMENT_REQUIRED",
  });

export type MentorAnswerValue = z.infer<typeof MentorAnswerInput>;

export async function answerAsMentor(
  adminClient: SupabaseClient,
  rawToken: string,
  value: MentorAnswerValue,
): Promise<void> {
  if (!looksLikeSupervisorToken(rawToken)) {
    throw new Error("PRACTICE_SUPERVISOR_LINK_INVALID");
  }
  const { error } = await adminClient.rpc("answer_practice_as_mentor", {
    target_token_hash: hashInvitationToken(rawToken),
    target_mentor_name: value.mentorName,
    target_approved: value.approved,
    target_comment: value.comment === "" ? null : value.comment,
  });
  if (error) {
    throw new Error(`PRACTICE_SUPERVISOR_ANSWER_FAILED:${error.message}`);
  }
}
