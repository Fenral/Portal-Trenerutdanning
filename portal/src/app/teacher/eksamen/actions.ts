"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { withTeacherScope } from "@/features/access/teacher-scope";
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

/** Tilbake til samme kurs: siden uten ?kurs= ville vist standardkurset. */
async function backTo(
  client: Awaited<ReturnType<typeof createSupabaseServerClient>>,
  enrollmentId: string,
  toParticipants = false,
): Promise<(notice: string) => string> {
  const enrollment = await client
    .from("enrollments")
    .select("course_run_id")
    .eq("id", enrollmentId)
    .maybeSingle();
  return (notice) =>
    withTeacherScope(
      toParticipants
        ? `/teacher/participants?notice=${notice}&deltaker=${encodeURIComponent(enrollmentId)}`
        : `/teacher/eksamen?notice=${notice}#rad-${enrollmentId}`,
      (enrollment.data?.course_run_id as string | undefined) ?? null,
    );
}

export async function grantExamDeadlineAction(
  formData: FormData,
): Promise<never> {
  const enrollmentId = textValue(formData, "enrollmentId");
  const date = textValue(formData, "deadline");
  const client = await createSupabaseServerClient();
  const back = await backTo(client, enrollmentId);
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

  revalidatePath("/teacher", "layout");
  revalidatePath("/student", "layout");
  redirect(back("deadline"));
}

export async function recordExamResultAction(
  formData: FormData,
): Promise<never> {
  const enrollmentId = textValue(formData, "enrollmentId");
  const activityId = textValue(formData, "activityId");
  const passed = textValue(formData, "intent") === "pass";
  const client = await createSupabaseServerClient();
  const back = await backTo(
    client,
    enrollmentId,
    // Bare to faste mål; verdien fra skjemaet blir aldri en adresse.
    textValue(formData, "returnTo") === "participants",
  );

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

  revalidatePath("/teacher", "layout");
  revalidatePath("/student", "layout");
  redirect(back(passed ? "passed" : "failed"));
}
