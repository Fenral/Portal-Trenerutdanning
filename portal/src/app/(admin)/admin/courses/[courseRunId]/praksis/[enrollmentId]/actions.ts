"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { decidePractice } from "@/features/practice/supervisor-data";
import { createSupabaseServerClient } from "@/lib/supabase/server";

function textValue(formData: FormData, name: string): string {
  const value = formData.get(name);
  return typeof value === "string" ? value.trim() : "";
}

/** Administrator avgjør praksisen. Databasen sjekker rollen. */
export async function decidePracticeAction(formData: FormData): Promise<never> {
  const enrollmentId = textValue(formData, "enrollmentId");
  const approved = textValue(formData, "intent") === "approve";
  const back = (notice: string) =>
    `/admin/courses/${encodeURIComponent(textValue(formData, "courseRunId"))}/praksis/${encodeURIComponent(enrollmentId)}?notice=${notice}`;

  try {
    await decidePractice(await createSupabaseServerClient(), {
      enrollmentId,
      activityId: textValue(formData, "activityId"),
      approved,
      comment: textValue(formData, "comment"),
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    redirect(
      back(
        message.includes("COMMENT_REQUIRED")
          ? "kommentar"
          : message.includes("MISSING") || message.includes("EXCEEDED")
            ? "mangler"
            : "feil",
      ),
    );
  }

  for (const path of ["/admin", "/teacher", "/student"]) {
    revalidatePath(path, "layout");
  }
  redirect(back(approved ? "godkjent" : "underkjent"));
}
