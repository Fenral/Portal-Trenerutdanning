"use server";

import type { SupabaseClient } from "@supabase/supabase-js";
import { revalidatePath } from "next/cache";

import { allowAttempt } from "@/features/access/attempt-limit";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getApplicationUrl, isDemoMode } from "@/lib/supabase/environment";

import {
  activateSupervisorLink,
  newSupervisorToken,
  queueMentorEmail,
  requestPracticeSignoff,
  revokeSupervisorLink,
  saveSupervisor,
  type PracticeSignoff,
} from "./supervisor-data";
import { parseSupervisorInput, supervisorLinkUrl } from "./supervisor-link";

/**
 * Handlingene for mentoren i klubben, delt av deltakerens praksisside og
 * praksisrapporten til kurslærer og administrator. Databasen avgjør hvem som
 * får gjøre hva; her valideres bare skjemaet.
 *
 * Navn og e-post ligger i tilstanden, aldri i URL-en: de tilhører en
 * tredjeperson.
 */

function textValue(formData: FormData, name: string): string {
  const value = formData.get(name);
  return typeof value === "string" ? value.trim() : "";
}

function practiceRef(formData: FormData) {
  return {
    enrollmentId: textValue(formData, "enrollmentId"),
    activityId: textValue(formData, "activityId"),
  };
}

function refresh(): void {
  revalidatePath("/student", "layout");
  revalidatePath("/teacher", "layout");
  revalidatePath("/admin", "layout");
}

export type SupervisorFormState = Readonly<{
  ok: boolean;
  message: string;
  field?: "fullName" | "email";
  values?: Readonly<{ fullName: string; email: string }>;
  /** Bare i demoen, der det ikke sendes e-post. */
  demoUrl?: string | null;
}> | null;

/**
 * Gir praksisen til mentoren. E-posten går gjennom køen, så deltakeren får
 * sendt selv om e-posten ikke virker akkurat nå: da prøver køen igjen, og
 * administrator ser e-posten som ikke kom fram. I demoen sendes ingen e-post,
 * og lenken vises i stedet. Null når ingenting ble lagt i kø: da åpnes loggen
 * igjen.
 */
async function deliverToMentor(
  client: SupabaseClient,
  ref: Readonly<{ enrollmentId: string; activityId: string }>,
  signoff: PracticeSignoff,
): Promise<Readonly<{ demoUrl: string | null }> | null> {
  try {
    const adminClient = createSupabaseAdminClient();
    if (!isDemoMode()) {
      await queueMentorEmail(adminClient, signoff.linkId);
      return { demoUrl: null };
    }
    const token = newSupervisorToken();
    await activateSupervisorLink(adminClient, signoff.linkId, token.tokenHash);
    return { demoUrl: supervisorLinkUrl(getApplicationUrl(), token.rawToken) };
  } catch {
    if (!signoff.resent) {
      await revokeSupervisorLink(client, ref).catch(() => undefined);
    }
    return null;
  }
}

export async function saveSupervisorAction(
  _previous: SupervisorFormState,
  formData: FormData,
): Promise<SupervisorFormState> {
  const values = {
    fullName: textValue(formData, "fullName"),
    email: textValue(formData, "email"),
  };
  const parsed = parseSupervisorInput(values);
  if (!parsed.ok) {
    const field = parsed.errors.fullName ? "fullName" : "email";
    return {
      ok: false,
      field,
      message: parsed.errors[field] ?? "Skjemaet er ugyldig.",
      values,
    };
  }

  const ref = practiceRef(formData);
  const client = await createSupabaseServerClient();
  let forwarded: PracticeSignoff | null;
  try {
    forwarded = await saveSupervisor(client, { ...ref, ...parsed.value });
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    return {
      ok: false,
      ...(message.includes("IS_STUDENT") ? { field: "email" as const } : {}),
      message: message.includes("IS_STUDENT")
        ? "Kontaktpersonen kan ikke være deltakeren selv."
        : message.includes("LOCKED")
          ? "Kontaktpersonen er alt registrert. Kurslæreren kan bytte."
          : "Vi fikk ikke lagret kontaktpersonen. Prøv igjen.",
      values,
    };
  }

  if (!forwarded) {
    refresh();
    return { ok: true, message: "Kontaktpersonen er lagret." };
  }

  // Praksisen lå hos den forrige mentoren, og går videre til den nye.
  const delivered = await deliverToMentor(client, ref, forwarded);
  refresh();
  if (!delivered) {
    return {
      ok: false,
      message:
        "Kontaktpersonen er lagret, men praksisen ble ikke sendt videre. Be deltakeren sende den på nytt.",
    };
  }
  return {
    ok: true,
    message: `Kontaktpersonen er lagret, og praksisen er sendt til ${forwarded.supervisorName}.`,
    demoUrl: delivered.demoUrl,
  };
}

export type SupervisorLinkState = Readonly<
  | { kind: "error"; message: string }
  | { kind: "revoked"; at: number }
  | {
      kind: "sent";
      at: number;
      supervisorName: string;
      /** Bare i demoen, der det ikke sendes e-post. Ellers alltid null. */
      demoUrl: string | null;
    }
> | null;

/** 5 forsøk i kvarteret per praksis, så e-posten ikke kan brukes til å spamme. */
const LINK_LIMITS = { perAccount: 5, perIp: 30 } as const;

/** Feilkoder fra databasen, i klartekst for deltakeren. */
function linkErrorMessage(message: string): string {
  if (message.includes("PRACTICE_SUPERVISOR_MISSING"))
    return "Legg til kontaktperson først.";
  if (message.includes("PRACTICE_MINUTES_MISSING"))
    return "Totalen er ikke nådd ennå.";
  if (message.includes("PRACTICE_REQUIREMENTS_MISSING"))
    return "Alle krav må være ferdige før du sender praksisen.";
  if (message.includes("PRACTICE_PLANNING_LIMIT_EXCEEDED"))
    return "Du har ført mer planlegging enn det som kan telle.";
  if (message.includes("PRACTICE_SUBMISSION_STATE_INVALID"))
    return "Praksisen er alt sendt.";
  if (message.includes("ATTEMPTS_EXHAUSTED"))
    return "Du har brukt alle tre forsøkene.";
  return "Praksisen ble ikke sendt. Prøv igjen.";
}

const NOT_SENT = "Praksisen ble ikke sendt. Prøv igjen.";

/**
 * «Send»: praksisen går til mentoren på e-post, og loggen låses til hen har
 * svart. Ligger den der alt, sendes en ny e-post. Lenken vises aldri for
 * deltakeren, for den som har den, kan godkjenne.
 */
export async function sendPracticeToMentorAction(
  _previous: SupervisorLinkState,
  formData: FormData,
): Promise<SupervisorLinkState> {
  const ref = practiceRef(formData);

  if (
    !(await allowAttempt("kontaktperson-lenke", ref.enrollmentId, LINK_LIMITS))
  ) {
    return {
      kind: "error",
      message: "Du har sendt mange ganger på kort tid. Vent et kvarter.",
    };
  }

  const client = await createSupabaseServerClient();
  let signoff;
  try {
    signoff = await requestPracticeSignoff(client, ref);
  } catch (error) {
    return {
      kind: "error",
      message: linkErrorMessage(error instanceof Error ? error.message : ""),
    };
  }

  const delivered = await deliverToMentor(client, ref, signoff);
  refresh();
  if (!delivered) return { kind: "error", message: NOT_SENT };
  return {
    kind: "sent",
    at: Date.now(),
    supervisorName: signoff.supervisorName,
    demoUrl: delivered.demoUrl,
  };
}

export async function revokeSupervisorLinkAction(
  _previous: SupervisorLinkState,
  formData: FormData,
): Promise<SupervisorLinkState> {
  try {
    const client = await createSupabaseServerClient();
    await revokeSupervisorLink(client, practiceRef(formData));
  } catch {
    return {
      kind: "error",
      message: "Vi fikk ikke tatt praksisen tilbake. Prøv igjen.",
    };
  }
  refresh();
  return { kind: "revoked", at: Date.now() };
}
