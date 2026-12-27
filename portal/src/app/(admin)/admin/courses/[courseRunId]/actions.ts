"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { copyLearningPath } from "@/features/courses/copy-learning-path";
import { createSupabaseServerClient } from "@/lib/supabase/server";

function textValue(formData: FormData, name: string): string {
  const value = formData.get(name);
  return typeof value === "string" ? value.trim() : "";
}

async function runEnrollmentLifecycleAction(
  formData: FormData,
  rpcName: "withdraw_enrollment" | "reopen_enrollment",
  reason: string,
  successNotice: string,
): Promise<never> {
  const courseRunId = textValue(formData, "courseRunId");
  const enrollmentId = textValue(formData, "enrollmentId");
  const detailPath = `/admin/courses/${courseRunId}`;
  const client = await createSupabaseServerClient();
  const result = await client.rpc(rpcName, {
    target_enrollment_id: enrollmentId,
    target_reason: reason,
  });

  if (result.error) {
    redirect(
      `${detailPath}?notice=${
        result.error.message === "ENROLLMENT_REASON_REQUIRED"
          ? "lifecycle-reason-required"
          : "lifecycle-error"
      }`,
    );
  }

  revalidatePath(detailPath);
  revalidatePath("/teacher/participants");
  revalidatePath("/student");
  redirect(`${detailPath}?notice=${successNotice}`);
}

const moveNotices: Readonly<Record<string, string>> = {
  ENROLLMENT_MOVE_ALREADY_THERE: "move-already-there",
  ENROLLMENT_MOVE_PATH_MISMATCH: "move-path-mismatch",
};

export async function moveEnrollmentAction(formData: FormData): Promise<never> {
  const courseRunId = textValue(formData, "courseRunId");
  const targetCourseRunId = textValue(formData, "targetCourseRunId");
  const detailPath = `/admin/courses/${courseRunId}`;
  // Databasefunksjonen avviser alle andre enn utdanningsansvarlig.
  const client = await createSupabaseServerClient();
  const result = await client.rpc("move_enrollment", {
    target_enrollment_id: textValue(formData, "enrollmentId"),
    target_course_run_id: targetCourseRunId,
  });

  if (result.error) {
    redirect(
      `${detailPath}?notice=${moveNotices[result.error.message] ?? "move-error"}`,
    );
  }

  revalidatePath(detailPath);
  revalidatePath(`/admin/courses/${targetCourseRunId}`);
  revalidatePath("/teacher", "layout");
  revalidatePath("/student", "layout");
  redirect(`${detailPath}?notice=moved`);
}

export async function withdrawEnrollmentAction(
  formData: FormData,
): Promise<never> {
  return runEnrollmentLifecycleAction(
    formData,
    "withdraw_enrollment",
    textValue(formData, "reason"),
    "lifecycle-withdrawn",
  );
}

export async function reopenEnrollmentAction(
  formData: FormData,
): Promise<never> {
  return runEnrollmentLifecycleAction(
    formData,
    "reopen_enrollment",
    "Gjenåpnet fra administrasjonsbildet",
    "lifecycle-reopened",
  );
}

export async function setUniversityCompletionAction(
  formData: FormData,
): Promise<never> {
  const courseRunId = textValue(formData, "courseRunId");
  const enrollmentId = textValue(formData, "enrollmentId");
  const completed = formData.get("completed") === "on";
  const detailPath = `/admin/courses/${courseRunId}`;
  const client = await createSupabaseServerClient();
  const result = await client.rpc("set_university_completion", {
    target_enrollment_id: enrollmentId,
    target_completed: completed,
    target_note: completed
      ? "Universitetskravet er kontrollert manuelt"
      : "Universitetsgodkjenningen er trukket tilbake manuelt",
  });

  if (result.error) redirect(`${detailPath}?notice=university-error`);

  revalidatePath(detailPath);
  revalidatePath("/teacher/participants");
  revalidatePath("/student");
  revalidatePath("/student/certificates");
  redirect(`${detailPath}?notice=university-saved`);
}

export async function copyLearningPathAction(
  formData: FormData,
): Promise<never> {
  const courseRunId = textValue(formData, "courseRunId");
  const sourceCourseRunId = textValue(formData, "sourceCourseRunId");
  const detailPath = `/admin/courses/${courseRunId}`;

  // Databasefunksjonen avviser alle andre enn utdanningsansvarlig.
  const client = await createSupabaseServerClient();
  const result = await copyLearningPath(client, sourceCourseRunId, courseRunId);

  revalidatePath(detailPath);
  revalidatePath("/student");
  redirect(`${detailPath}?notice=${result.ok ? "path-copied" : "path-error"}`);
}
