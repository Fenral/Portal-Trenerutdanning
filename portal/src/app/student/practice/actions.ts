"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { withCourseScope } from "@/features/courses/my-courses";
import { addAttestor, removeAttestor } from "@/features/practice/attestor-data";
import { addPracticeEntry, submitPractice } from "@/features/practice/data";
import { createSupabaseServerClient } from "@/lib/supabase/server";

function textValue(formData: FormData, name: string): string {
  const value = formData.get(name);
  return typeof value === "string" ? value.trim() : "";
}

/**
 * Kursvalget må overleve en server-action. Uten det landet studenten på
 * /student/practice uten scope etter innsending, og siden falt tilbake på
 * «første påmelding» — altså et annet kurs enn det hun sto i.
 */
function practicePath(formData: FormData): string {
  return withCourseScope(
    "/student/practice",
    textValue(formData, "courseRunId") || null,
  );
}

function withNotice(path: string, notice: string): string {
  return `${path}${path.includes("?") ? "&" : "?"}notice=${notice}`;
}

function integerValue(formData: FormData, name: string): number | null {
  const value = Number(textValue(formData, name));
  return Number.isInteger(value) ? value : null;
}

export async function addPracticeEntryAction(
  formData: FormData,
): Promise<never> {
  const hours = integerValue(formData, "hours");
  const minutePart = integerValue(formData, "minutePart");
  const path = practicePath(formData);

  if (
    hours === null ||
    minutePart === null ||
    hours < 0 ||
    minutePart < 0 ||
    minutePart > 59 ||
    hours * 60 + minutePart <= 0
  ) {
    redirect(withNotice(path, "duration"));
  }

  const client = await createSupabaseServerClient();

  try {
    await addPracticeEntry(client, {
      enrollmentId: textValue(formData, "enrollmentId"),
      activityId: textValue(formData, "activityId"),
      occurredOn: textValue(formData, "occurredOn"),
      minutes: hours * 60 + minutePart,
      category: textValue(formData, "category") as "delivery" | "planning",
      description: textValue(formData, "description"),
      idempotencyKey: textValue(formData, "idempotencyKey"),
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    const notice = message.includes("PRACTICE_PLANNING_LIMIT_EXCEEDED")
      ? "planning-limit"
      : message.includes("PRACTICE_ENTRY_DATE_INVALID")
        ? "date"
        : "entry-error";
    redirect(withNotice(path, notice));
  }

  revalidatePath(path);
  revalidatePath("/student");
  redirect(withNotice(path, "entry-added"));
}

export async function submitPracticeAction(formData: FormData): Promise<never> {
  const path = practicePath(formData);
  const client = await createSupabaseServerClient();

  try {
    await submitPractice(client, {
      enrollmentId: textValue(formData, "enrollmentId"),
      activityId: textValue(formData, "activityId"),
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    const notice = message.includes("PRACTICE_MINUTES_MISSING")
      ? "incomplete"
      : "submit-error";
    redirect(withNotice(path, notice));
  }

  revalidatePath(path);
  revalidatePath("/teacher");
  redirect(withNotice(path, "submitted"));
}

/**
 * Tilstanden skjemaet får tilbake ved valideringsfeil.
 *
 * Verdiene ligger her og IKKE i URL-en: navn, mobil og e-post tilhører en
 * tredjeperson som aldri har brukt portalen. I URL-en ville de havnet i
 * nettleserhistorikk, referrer-header og hver eneste serverlogg — altså helt
 * utenfor løpet som skrubber attestantdata ved anonymisering.
 */
export type AttestorFormState = Readonly<{
  field: string;
  message: string;
  values: Readonly<{ fullName: string; mobile: string; email: string }>;
}> | null;

export async function addAttestorAction(
  _previous: AttestorFormState,
  formData: FormData,
): Promise<AttestorFormState> {
  const client = await createSupabaseServerClient();

  const values = {
    fullName: textValue(formData, "fullName"),
    mobile: textValue(formData, "mobile"),
    email: textValue(formData, "email"),
  };

  const result = await addAttestor(client, {
    practiceEntryId: textValue(formData, "practiceEntryId"),
    enrollmentId: textValue(formData, "enrollmentId"),
    courseRunId: textValue(formData, "courseRunId"),
    ...values,
  });

  if (!result.ok) {
    // Returneres til nettopp det skjemaet som feilet. Søskenskjemaene har sin
    // egen tilstand og berøres ikke.
    return { field: result.field, message: result.message, values };
  }

  revalidatePath("/student/practice");
  return null;
}

export async function removeAttestorAction(formData: FormData): Promise<never> {
  const path = practicePath(formData);
  const client = await createSupabaseServerClient();

  try {
    await removeAttestor(client, textValue(formData, "attestorId"));
  } catch {
    redirect(withNotice(path, "attestor-error"));
  }

  revalidatePath(path);
  redirect(withNotice(path, "attestor-removed"));
}
