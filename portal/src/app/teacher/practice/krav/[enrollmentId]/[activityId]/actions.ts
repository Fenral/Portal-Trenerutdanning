"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { reviewPracticeRequirement } from "@/features/practice/plan-data";
import { createSupabaseServerClient } from "@/lib/supabase/server";

function textValue(formData: FormData, name: string): string {
  const value = formData.get(name);
  return typeof value === "string" ? value.trim() : "";
}

export async function reviewRequirementAction(
  formData: FormData,
): Promise<never> {
  const enrollmentId = textValue(formData, "enrollmentId");
  const activityId = textValue(formData, "activityId");
  const requirementId = textValue(formData, "requirementId");
  const intent =
    textValue(formData, "intent") === "approve"
      ? "approve"
      : "request_revision";
  const path = `/teacher/practice/krav/${enrollmentId}/${activityId}`;
  const client = await createSupabaseServerClient();

  try {
    await reviewPracticeRequirement(client, {
      enrollmentId,
      activityId,
      requirementId,
      action: intent,
      comment: textValue(formData, "comment"),
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    redirect(
      `${path}?notice=${message.includes("COMMENT_REQUIRED") ? "comment" : "error"}#krav-${requirementId}`,
    );
  }

  revalidatePath("/teacher", "layout");
  revalidatePath("/student", "layout");
  redirect(
    `${path}?notice=${intent === "approve" ? "approved" : "returned"}#krav-${requirementId}`,
  );
}
