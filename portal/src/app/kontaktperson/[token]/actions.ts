"use server";

import { redirect } from "next/navigation";

import { allowAttempt } from "@/features/access/attempt-limit";
import {
  answerAsMentor,
  MentorAnswerInput,
} from "@/features/practice/supervisor-data";
import {
  looksLikeSupervisorToken,
  SUPERVISOR_PATH,
} from "@/features/practice/supervisor-link";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

import { SUPERVISOR_PAGE_LIMITS } from "./limits";

export type MentorAnswerState = Readonly<{
  message: string;
  values: Readonly<{ mentorName: string; comment: string }>;
}> | null;

function textValue(formData: FormData, name: string): string {
  const value = formData.get(name);
  return typeof value === "string" ? value.trim() : "";
}

/**
 * Mentoren svarer. Ingen innlogging: lenkens kode er eneste nøkkel, og
 * databasefunksjonen sjekker den på nytt før noe lagres. Bare knappene på
 * siden svarer; å åpne lenken endrer aldri noe, for e-postfiltre åpner lenker.
 */
export async function answerPracticeAction(
  _previous: MentorAnswerState,
  formData: FormData,
): Promise<MentorAnswerState> {
  const token = textValue(formData, "token");
  const values = {
    mentorName: textValue(formData, "mentorName"),
    comment: textValue(formData, "comment"),
  };
  const fail = (message: string): MentorAnswerState => ({ message, values });

  if (!looksLikeSupervisorToken(token)) {
    return fail("Lenken er ikke gyldig. Åpne den fra e-posten på nytt.");
  }
  if (!(await allowAttempt("kontaktperson", token, SUPERVISOR_PAGE_LIMITS))) {
    return fail("Mange forsøk på kort tid. Vent et kvarter og prøv igjen.");
  }

  const answer = textValue(formData, "answer");
  if (answer !== "approve" && answer !== "decline") {
    return fail("Velg «Jeg godkjenner» eller «Jeg godkjenner ikke».");
  }
  const parsed = MentorAnswerInput.safeParse({
    ...values,
    approved: answer === "approve",
  });
  if (!parsed.success) {
    return fail(
      parsed.error.issues.some((issue) => issue.message === "COMMENT_REQUIRED")
        ? "Skriv hva som mangler, så deltakeren vet hva som må rettes."
        : "Skriv navnet ditt. Kommentaren kan være på inntil 2000 tegn.",
    );
  }

  try {
    await answerAsMentor(createSupabaseAdminClient(), token, parsed.data);
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    // Svart fra en annen fane: siden viser svaret som gjelder.
    if (!message.includes("ANSWERED")) {
      return fail(
        message.includes("LINK_INVALID")
          ? "Lenken virker ikke lenger. Be deltakeren sende praksisen på nytt."
          : "Svaret ble ikke lagret. Prøv igjen.",
      );
    }
  }

  redirect(`${SUPERVISOR_PATH}/${token}`);
}
