"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { withTeacherScope } from "@/features/access/teacher-scope";
import { recordExamResult } from "@/features/exams/teacher-exams";
import { createSupabaseServerClient } from "@/lib/supabase/server";

function textValue(formData: FormData, name: string): string {
  const value = formData.get(name);
  return typeof value === "string" ? value.trim() : "";
}

export async function recordExamResultAction(
  formData: FormData,
): Promise<never> {
  const enrollmentId = textValue(formData, "enrollmentId");
  const activityId = textValue(formData, "activityId");
  const passed = textValue(formData, "intent") === "pass";
  // Bare to faste mål; verdien fra skjemaet blir aldri en adresse.
  const target = (notice: string) =>
    textValue(formData, "returnTo") === "participants"
      ? `/teacher/participants?notice=${notice}&deltaker=${encodeURIComponent(enrollmentId)}`
      : `/teacher/eksamen?notice=${notice}#rad-${enrollmentId}`;
  const client = await createSupabaseServerClient();
  // Tilbake til samme kurs: siden uten ?kurs= ville vist standardkurset.
  const enrollment = await client
    .from("enrollments")
    .select("course_run_id")
    .eq("id", enrollmentId)
    .maybeSingle();
  const back = (notice: string) =>
    withTeacherScope(
      target(notice),
      (enrollment.data?.course_run_id as string | undefined) ?? null,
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
