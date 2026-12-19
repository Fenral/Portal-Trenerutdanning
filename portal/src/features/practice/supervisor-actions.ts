"use server";

import { revalidatePath } from "next/cache";

import { allowAttempt } from "@/features/access/attempt-limit";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getApplicationUrl } from "@/lib/supabase/environment";

import {
  createSupervisorLink,
  mailSupervisorLink,
  revokeSupervisorLink,
  saveSupervisor,
} from "./supervisor-data";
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
    }
> | null;

/** Lager lenken med 5 forsøk i kvarteret per praksis, så e-posten ikke kan brukes til å spamme. */
const LINK_LIMITS = { perAccount: 5, perIp: 30 } as const;

export async function requestSupervisorConfirmationAction(
  _previous: SupervisorLinkState,
  formData: FormData,
): Promise<SupervisorLinkState> {
  const ref = practiceRef(formData);

  if (!(await allowAttempt("veileder-lenke", ref.enrollmentId, LINK_LIMITS))) {
    return {
      kind: "error",
      message: "Du har laget mange lenker på kort tid. Vent et kvarter.",
    };
  }

  let issued;
  try {
    const client = await createSupabaseServerClient();
    issued = await createSupervisorLink(client, ref);
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    return {
      kind: "error",
      message: message.includes("PRACTICE_SUPERVISOR_MISSING")
        ? "Før veilederens navn og e-post først."
        : "Vi fikk ikke laget lenken. Prøv igjen.",
    };
  }

  const url = supervisorLinkUrl(getApplicationUrl(), issued.rawToken);
  const emailed = await mailSupervisorLink({
    supervisorName: issued.supervisorName,
    supervisorEmail: issued.supervisorEmail,
    studentName: issued.studentName,
    url,
    expiresAt: issued.expiresAt,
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
      message: "Vi fikk ikke trukket tilbake lenken. Prøv igjen.",
    };
  }
  refresh();
  return { kind: "revoked", at: Date.now() };
}
