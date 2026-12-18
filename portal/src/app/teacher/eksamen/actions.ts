"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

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
  const anchor = `#rad-${enrollmentId}`;
  const client = await createSupabaseServerClient();

  try {
    await recordExamResult(client, {
      enrollmentId,
      activityId,
      passed,
      comment: textValue(formData, "comment"),
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    redirect(
      `/teacher/eksamen?notice=${message.includes("COMMENT_REQUIRED") ? "comment" : "error"}${anchor}`,
    );
  }

  revalidatePath("/teacher", "layout");
  revalidatePath("/student", "layout");
  redirect(`/teacher/eksamen?notice=${passed ? "passed" : "failed"}${anchor}`);
}
