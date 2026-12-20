"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { withCourseScope } from "@/features/courses/my-courses";

import { allowAttempt } from "@/features/access/attempt-limit";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getApplicationUrl } from "@/lib/supabase/environment";

import {
  createSupervisorLink,
  mailSupervisorLink,
  revokeSupervisorLink,
  saveSupervisor,
} from "./supervisor-data";
import { submitPractice } from "./data";
import { parseSupervisorInput, supervisorLinkUrl } from "./supervisor-link";

/**
 * Handlingene for veileder i klubben, delt av deltakerens praksisside og
 * kurslærerens praksisrapport. Databasen avgjør hvem som får gjøre hva; her
 * valideres bare skjemaet.
 *
 * Navn og e-post ligger i tilstanden, aldri i URL-en: de tilhører en
 * tredjeperson. Det samme gjelder lenken, som gir lesetilgang til loggen.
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
  } catch {
    return {
      ok: false,
      message: "Vi fikk ikke lagret veilederen. Prøv igjen.",
      values,
    };
  }

  refresh();
  return { ok: true, message: "Veilederen er lagret." };
}

export type SupervisorLinkState = Readonly<
  | { kind: "error"; message: string }
  | { kind: "revoked"; at: number }
  | {
      kind: "issued";
      at: number;
      emailed: boolean;
      supervisorName: string;
      supervisorEmail: string;
      expiresAt: string;
      /** Bare når e-posten ikke ble sendt: deltakeren deler lenken selv. */
      url: string | null;
      /** Lenken kom fra «Send hele praksisen». */
      submitsPractice: boolean;
    }
> | null;

/** Lager lenken med 5 forsøk i kvarteret per praksis, så e-posten ikke kan brukes til å spamme. */
const LINK_LIMITS = { perAccount: 5, perIp: 30 } as const;

/** Feilkoder fra databasen, i klartekst for deltakeren. */
function linkErrorMessage(message: string): string {
  if (message.includes("PRACTICE_SUPERVISOR_MISSING"))
    return "Før veilederens navn og e-post først.";
  if (message.includes("PRACTICE_MINUTES_MISSING"))
    return "Totalen er ikke nådd ennå.";
  if (message.includes("PRACTICE_REQUIREMENTS_MISSING"))
    return "Alle krav må være godkjent før du sender hele praksisen.";
  if (message.includes("PRACTICE_PLANNING_LIMIT_EXCEEDED"))
    return "Du har ført mer planlegging enn det som kan telle.";
  if (message.includes("PRACTICE_SUBMISSION_STATE_INVALID"))
    return "Praksisen ligger allerede hos kurslæreren.";
  return "Vi fikk ikke laget lenken. Prøv igjen.";
}

/** Databasen mangler request_practice_signoff (migrasjonen er ikke kjørt). */
function signoffUnavailable(message: string): boolean {
  return (
    message.includes("request_practice_signoff") &&
    message.includes("Could not find the function")
  );
}

/**
 * Lager lenken og sender den til veilederen. Med purpose=signoff er det
 * «Send hele praksisen»: når veilederen bekrefter loggen, går praksisen til
 * kurslæreren.
 */
export async function requestSupervisorConfirmationAction(
  _previous: SupervisorLinkState,
  formData: FormData,
): Promise<SupervisorLinkState> {
  const ref = practiceRef(formData);
  const submitsPractice = textValue(formData, "purpose") === "signoff";

  if (!(await allowAttempt("veileder-lenke", ref.enrollmentId, LINK_LIMITS))) {
    return {
      kind: "error",
      message: "Du har laget mange lenker på kort tid. Vent et kvarter.",
    };
  }

  const client = await createSupabaseServerClient();
  let issued;
  try {
    issued = await createSupervisorLink(client, ref, { submitsPractice });
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    if (submitsPractice && signoffUnavailable(message)) {
      // Uten migrasjonen: send inn til kurslæreren som før.
      return submitDirectly(formData);
    }
    return { kind: "error", message: linkErrorMessage(message) };
  }

  const url = supervisorLinkUrl(getApplicationUrl(), issued.rawToken);
  const emailed = await mailSupervisorLink({
    supervisorName: issued.supervisorName,
    supervisorEmail: issued.supervisorEmail,
    studentName: issued.studentName,
    url,
    expiresAt: issued.expiresAt,
    submitsPractice,
  });

  refresh();
  return {
    kind: "issued",
    at: Date.now(),
    emailed,
    supervisorName: issued.supervisorName,
    supervisorEmail: issued.supervisorEmail,
    expiresAt: issued.expiresAt,
    url: emailed ? null : url,
    submitsPractice,
  };
}

function practicePath(formData: FormData): string {
  return withCourseScope(
    "/student/practice",
    textValue(formData, "courseRunId") || null,
  );
}

async function submitDirectly(formData: FormData): Promise<never> {
  const path = practicePath(formData);
  const separator = path.includes("?") ? "&" : "?";
  try {
    const client = await createSupabaseServerClient();
    await submitPractice(client, practiceRef(formData));
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    const notice = message.includes("PRACTICE_MINUTES_MISSING")
      ? "incomplete"
      : message.includes("PRACTICE_REQUIREMENTS_MISSING")
        ? "requirements-missing"
        : "submit-error";
    redirect(`${path}${separator}notice=${notice}`);
  }
  refresh();
  redirect(`${path}${separator}notice=submitted`);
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
      message: "Vi fikk ikke trukket tilbake lenken. Prøv igjen.",
    };
  }
  refresh();
  return { kind: "revoked", at: Date.now() };
}
