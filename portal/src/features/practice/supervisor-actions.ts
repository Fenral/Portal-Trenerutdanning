"use server";

import { revalidatePath } from "next/cache";

import { allowAttempt } from "@/features/access/attempt-limit";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getApplicationUrl, isDemoMode } from "@/lib/supabase/environment";

import {
  activateSupervisorLink,
  mailSupervisorLink,
  newSupervisorToken,
  requestPracticeSignoff,
  revokeSupervisorLink,
  saveSupervisor,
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
}> | null;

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

  try {
    const client = await createSupabaseServerClient();
    await saveSupervisor(client, { ...practiceRef(formData), ...parsed.value });
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    return {
      ok: false,
      ...(message.includes("IS_STUDENT") ? { field: "email" as const } : {}),
      message: message.includes("IS_STUDENT")
        ? "Mentoren kan ikke være deltakeren selv."
        : message.includes("LOCKED")
          ? "Mentoren er alt registrert. Kurslæreren kan bytte."
          : "Vi fikk ikke lagret mentoren. Prøv igjen.",
      values,
    };
  }

  refresh();
  return { ok: true, message: "Mentoren er lagret." };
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
    return "Legg til mentor først.";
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

const NOT_SENT =
  "E-posten til mentoren ble ikke sendt. Sjekk adressen og prøv igjen.";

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

  if (!(await allowAttempt("veileder-lenke", ref.enrollmentId, LINK_LIMITS))) {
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

  const token = newSupervisorToken();
  const url = supervisorLinkUrl(getApplicationUrl(), token.rawToken);
  const emailed = await mailSupervisorLink({ ...signoff, url });
  const showLink = !emailed && isDemoMode();
  try {
    if (!emailed && !showLink) throw new Error("NOT_SENT");
    await activateSupervisorLink(
      createSupabaseAdminClient(),
      signoff.linkId,
      token.tokenHash,
    );
  } catch {
    // Mentoren fikk ingenting: loggen skal ikke stå låst. En lenke hen har
    // fra før, virker fortsatt.
    if (!signoff.resent) {
      await revokeSupervisorLink(client, ref).catch(() => undefined);
    }
    refresh();
    return { kind: "error", message: NOT_SENT };
  }

  refresh();
  return {
    kind: "sent",
    at: Date.now(),
    supervisorName: signoff.supervisorName,
    demoUrl: showLink ? url : null,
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
