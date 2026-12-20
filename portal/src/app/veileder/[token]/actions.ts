"use server";

import { redirect } from "next/navigation";

import { allowAttempt } from "@/features/access/attempt-limit";
import {
  confirmAsSupervisor,
  SupervisorConfirmInput,
} from "@/features/practice/supervisor-data";
import {
  looksLikeSupervisorToken,
  SUPERVISOR_PATH,
} from "@/features/practice/supervisor-link";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

import { SUPERVISOR_PAGE_LIMITS } from "./limits";

function textValue(formData: FormData, name: string): string {
  const value = formData.get(name);
  return typeof value === "string" ? value.trim() : "";
}

/**
 * Veilederen bekrefter. Ingen innlogging: lenkens kode er eneste nøkkel, og
 * databasefunksjonen sjekker den på nytt (gyldig, ikke utløpt, ikke trukket
 * tilbake) før noe lagres.
 */
export async function confirmPracticeAction(
  formData: FormData,
): Promise<never> {
  const token = textValue(formData, "token");
  if (!looksLikeSupervisorToken(token)) redirect(SUPERVISOR_PATH);
  const page = `${SUPERVISOR_PATH}/${token}`;

  if (!(await allowAttempt("veileder", token, SUPERVISOR_PAGE_LIMITS))) {
    redirect(`${page}?melding=for-mange`);
  }

  const observed = textValue(formData, "observedEntryId");
  const parsed = SupervisorConfirmInput.safeParse({
    supervisorName: textValue(formData, "supervisorName"),
    logConfirmed: formData.get("logConfirmed") === "on",
    sessionObserved: formData.get("sessionObserved") === "on",
    observedEntryId: observed === "" ? null : observed,
    comment: textValue(formData, "comment"),
  });

  if (!parsed.success) {
    const nothing = parsed.error.issues.some(
      (issue) => issue.message === "NOTHING_CONFIRMED",
    );
    redirect(`${page}?melding=${nothing ? "ingenting" : "ugyldig"}#bekreft`);
  }

  let submitted = false;
  try {
    ({ submitted } = await confirmAsSupervisor(
      createSupabaseAdminClient(),
      token,
      parsed.data,
    ));
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    redirect(
      `${page}?melding=${message.includes("LINK_INVALID") ? "lenke" : "feil"}#bekreft`,
    );
  }

  redirect(`${page}?melding=${submitted ? "sendt" : "bekreftet"}`);
}
