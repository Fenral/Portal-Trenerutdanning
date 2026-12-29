"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { reopenAttempt } from "@/features/assessment/attempts";
import { osloTimestamp } from "@/features/courses/create-from-draft";
import {
  grantExamDeadline,
  recordExamResult,
} from "@/features/exams/teacher-exams";
import { createSupabaseServerClient } from "@/lib/supabase/server";

function textValue(formData: FormData, name: string): string {
  const value = formData.get(name);
  return typeof value === "string" ? value.trim() : "";
}

/** Tilbake til raden på samme kurs. Tilgangen avgjøres av databasen. */
function backTo(formData: FormData): (notice: string) => string {
  const courseRunId = encodeURIComponent(textValue(formData, "courseRunId"));
  const row = encodeURIComponent(textValue(formData, "enrollmentId"));
  return (notice) =>
    `/admin/courses/${courseRunId}/eksamen?notice=${notice}#rad-${row}`;
}

function refresh() {
  for (const path of ["/admin", "/teacher", "/student"]) {
    revalidatePath(path, "layout");
  }
}

export async function grantExamDeadlineAction(
  formData: FormData,
): Promise<never> {
  const enrollmentId = textValue(formData, "enrollmentId");
  const date = textValue(formData, "deadline");
  const client = await createSupabaseServerClient();
  const back = backTo(formData);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) redirect(back("deadline-invalid"));

  try {
    await grantExamDeadline(client, {
      enrollmentId,
      activityId: textValue(formData, "activityId"),
      // Fristen gjelder ut dagen, i norsk tid.
      deadline: osloTimestamp(date, "23:59"),
      reason: textValue(formData, "reason"),
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    redirect(
      back(
        message.includes("OVERRIDE_INVALID")
          ? "deadline-invalid"
          : "deadline-error",
      ),
    );
  }

  refresh();
  redirect(back("deadline"));
}

export async function recordExamResultAction(
  formData: FormData,
): Promise<never> {
  const enrollmentId = textValue(formData, "enrollmentId");
  const activityId = textValue(formData, "activityId");
  const passed = textValue(formData, "intent") === "pass";
  const client = await createSupabaseServerClient();
  const back = backTo(formData);

  try {
    await recordExamResult(client, {
      enrollmentId,
      activityId,
      passed,
      comment: textValue(formData, "comment"),
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    redirect(back(message.includes("COMMENT_REQUIRED") ? "comment" : "error"));
  }

  refresh();
  redirect(back(passed ? "passed" : "failed"));
}

/** «Gyldig fravær» eller et ekstra forsøk. Brukes også for praksisen. */
export async function reopenAttemptAction(formData: FormData): Promise<never> {
  const date = textValue(formData, "deadline");
  const kind = textValue(formData, "kind") === "extra" ? "extra" : "absence";
  const back =
    textValue(formData, "from") === "praksis"
      ? (notice: string) =>
          `/admin/courses/${encodeURIComponent(textValue(formData, "courseRunId"))}/praksis/${encodeURIComponent(textValue(formData, "enrollmentId"))}?notice=${notice}`
      : backTo(formData);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) redirect(back("forsok-dato"));

  try {
    await reopenAttempt(await createSupabaseServerClient(), {
      enrollmentId: textValue(formData, "enrollmentId"),
      activityId: textValue(formData, "activityId"),
      // Fristen gjelder ut dagen, i norsk tid.
      deadline: osloTimestamp(date, "23:59"),
      kind,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    redirect(
      back(message.includes("REOPEN_INVALID") ? "forsok-dato" : "forsok-feil"),
    );
  }

  refresh();
  redirect(back(kind === "extra" ? "ekstra" : "fravaer"));
}
