"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { withCourseScope } from "@/features/courses/my-courses";
import { addAttestor, removeAttestor } from "@/features/practice/attestor-data";
import { addPracticeEntry, submitPractice } from "@/features/practice/data";
import {
  choosePracticeElective,
  logPracticeSession,
  savePracticeSessionReflection,
  submitPracticeRequirement,
} from "@/features/practice/plan-data";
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
      : message.includes("PRACTICE_REQUIREMENTS_MISSING")
        ? "requirements-missing"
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

/**
 * Valgfri tid til planlegging og evaluering. Tomme felt betyr 0; ugyldige
 * verdier gir null.
 */
function planningMinutes(formData: FormData): number | null {
  const hoursText = textValue(formData, "planningHours");
  const minuteText = textValue(formData, "planningMinutePart");
  const hours = hoursText === "" ? 0 : Number(hoursText);
  const minutePart = minuteText === "" ? 0 : Number(minuteText);
  if (
    !Number.isInteger(hours) ||
    !Number.isInteger(minutePart) ||
    hours < 0 ||
    minutePart < 0 ||
    minutePart > 59
  ) {
    return null;
  }
  const total = hours * 60 + minutePart;
  return total <= 24 * 60 ? total : null;
}

function reflectionNotice(message: string): string {
  return message.includes("PRACTICE_REQUIREMENT_LOCKED")
    ? "requirement-locked"
    : message.includes("PRACTICE_LOG_LOCKED")
      ? "log-locked"
      : "reflection-error";
}

function sessionMinutes(formData: FormData): number | null {
  const hours = integerValue(formData, "hours");
  const minutePart = integerValue(formData, "minutePart");
  if (
    hours === null ||
    minutePart === null ||
    hours < 0 ||
    minutePart < 0 ||
    minutePart > 59
  ) {
    return null;
  }
  const total = hours * 60 + minutePart;
  return total > 0 && total <= 24 * 60 ? total : null;
}

/** Varsel og anker tilbake til det kravet eller den delen deltakeren sto i. */
function backTo(formData: FormData, notice: string, anchor: string): never {
  redirect(`${withNotice(practicePath(formData), notice)}#${anchor}`);
}

export async function logPracticeSessionAction(
  formData: FormData,
): Promise<never> {
  const minutes = sessionMinutes(formData);
  if (minutes === null) backTo(formData, "duration", "ny-okt");

  const planning = planningMinutes(formData);
  if (planning === null) backTo(formData, "duration", "ny-okt");
  const plan = textValue(formData, "plan");
  const evaluation = textValue(formData, "evaluation");
  const category =
    textValue(formData, "category") === "planning" ? "planning" : "delivery";

  const requirementValue = textValue(formData, "requirementId");
  const client = await createSupabaseServerClient();

  let entryId: string | null = null;
  try {
    entryId = await logPracticeSession(client, {
      enrollmentId: textValue(formData, "enrollmentId"),
      activityId: textValue(formData, "activityId"),
      occurredOn: textValue(formData, "occurredOn"),
      minutes,
      category,
      theme: textValue(formData, "theme"),
      targetGroup: textValue(formData, "targetGroup"),
      requirementId: requirementValue === "" ? null : requirementValue,
      idempotencyKey: textValue(formData, "idempotencyKey"),
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    const notice = message.includes("PRACTICE_ENTRY_DATE_INVALID")
      ? "date"
      : message.includes("PRACTICE_REQUIREMENT_LOCKED")
        ? "requirement-locked"
        : message.includes("PRACTICE_ELECTIVE_NOT_CHOSEN")
          ? "elective-not-chosen"
          : message.includes("PRACTICE_SESSION_INVALID")
            ? "session-invalid"
            : "entry-error";
    backTo(formData, notice, "ny-okt");
  }

  // Planlegging og evaluering på økta (Sivert 2026-12-20). Økta er lagret
  // uansett; feiler dette, får deltakeren beskjed og kan legge det til på økta.
  if (
    category === "delivery" &&
    entryId &&
    (plan !== "" || evaluation !== "" || planning > 0)
  ) {
    try {
      await savePracticeSessionReflection(client, {
        entryId,
        plan,
        evaluation,
        planningMinutes: planning,
        idempotencyKey: textValue(formData, "planningIdempotencyKey") || null,
      });
    } catch {
      revalidatePath("/student", "layout");
      backTo(formData, "session-added-reflection-error", `okt-${entryId}`);
    }
  }

  revalidatePath("/student", "layout");
  backTo(formData, "session-added", entryId ? `okt-${entryId}` : "okter");
}

export async function saveSessionReflectionAction(
  formData: FormData,
): Promise<never> {
  const entryId = textValue(formData, "entryId");
  const planning = planningMinutes(formData);
  if (planning === null) backTo(formData, "duration", `okt-${entryId}`);
  const client = await createSupabaseServerClient();

  try {
    await savePracticeSessionReflection(client, {
      entryId,
      plan: textValue(formData, "plan"),
      evaluation: textValue(formData, "evaluation"),
      planningMinutes: planning,
      idempotencyKey: textValue(formData, "planningIdempotencyKey") || null,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    backTo(formData, reflectionNotice(message), `okt-${entryId}`);
  }

  revalidatePath("/student", "layout");
  backTo(formData, "reflection-saved", `okt-${entryId}`);
}

export async function chooseElectiveAction(formData: FormData): Promise<never> {
  const requirementId = textValue(formData, "requirementId");
  const chosen = textValue(formData, "chosen") === "true";
  const client = await createSupabaseServerClient();

  try {
    await choosePracticeElective(client, {
      enrollmentId: textValue(formData, "enrollmentId"),
      activityId: textValue(formData, "activityId"),
      requirementId,
      chosen,
    });
  } catch {
    backTo(formData, "choice-error", "valgfrie");
  }

  revalidatePath("/student", "layout");
  backTo(formData, chosen ? "elective-chosen" : "elective-removed", "valgfrie");
}

export async function submitRequirementAction(
  formData: FormData,
): Promise<never> {
  const requirementId = textValue(formData, "requirementId");
  const client = await createSupabaseServerClient();

  try {
    await submitPracticeRequirement(client, {
      enrollmentId: textValue(formData, "enrollmentId"),
      activityId: textValue(formData, "activityId"),
      requirementId,
      note: textValue(formData, "note"),
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    backTo(
      formData,
      message.includes("MINUTES_MISSING")
        ? "requirement-minutes"
        : "requirement-error",
      `krav-${requirementId}`,
    );
  }

  revalidatePath("/student", "layout");
  revalidatePath("/teacher", "layout");
  backTo(formData, "requirement-submitted", `krav-${requirementId}`);
}
