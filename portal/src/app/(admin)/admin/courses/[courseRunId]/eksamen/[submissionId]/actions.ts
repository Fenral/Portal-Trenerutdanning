"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { loadTeacherAssignmentQueue } from "@/features/assessment/assignments/teacher-data";
import { reviewAssignment } from "@/features/assessment/assignments/review";
import { createSupabaseServerClient } from "@/lib/supabase/server";

function textValue(formData: FormData, name: string): string {
  const value = formData.get(name);
  return typeof value === "string" ? value.trim() : "";
}

const osloOffsetFormatter = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Europe/Oslo",
  timeZoneName: "longOffset",
});

function osloTimestamp(localDateTime: string): string | null {
  const match = localDateTime.match(/^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2})$/);
  if (!match) return null;
  const offsetName = osloOffsetFormatter
    .formatToParts(new Date(`${match[1]}T${match[2]}:00Z`))
    .find((part) => part.type === "timeZoneName")?.value;
  const offset = offsetName?.match(/^GMT([+-]\d{2}:\d{2})$/)?.[1];
  return offset ? `${match[1]}T${match[2]}:00${offset}` : null;
}

export async function reviewAssignmentAction(
  formData: FormData,
): Promise<never> {
  const submissionId = textValue(formData, "submissionId");
  const intent = textValue(formData, "intent");
  const courseRunId = encodeURIComponent(textValue(formData, "courseRunId"));
  const listPath = `/admin/courses/${courseRunId}/eksamen`;
  const detailPath = `${listPath}/${encodeURIComponent(submissionId)}`;
  const client = await createSupabaseServerClient();
  const deadlineInput = textValue(formData, "newDeadline");

  // Bokstavkarakter er et eget vedtak i RPC-en (`grade` + A–F). Uten denne
  // grenen kunne en letter-innlevering aldri lukkes: «approve» avvises med
  // ASSIGNMENT_REVIEW_STATE_INVALID for den skalaen.
  const grade = textValue(formData, "grade");
  const action =
    intent === "grade"
      ? "grade"
      : intent === "approve"
        ? "approve"
        : "request_revision";
  const resultValue =
    action === "grade" ? grade : action === "approve" ? "approved" : null;

  try {
    await reviewAssignment(client, {
      submissionId,
      action,
      resultValue,
      comment: textValue(formData, "comment"),
      newDeadline: deadlineInput ? osloTimestamp(deadlineInput) : null,
      deadlineReason: textValue(formData, "deadlineReason") || null,
    });
  } catch {
    redirect(`${detailPath}?notice=error`);
  }

  for (const path of ["/admin", "/teacher", "/student"]) {
    revalidatePath(path, "layout");
  }

  // Vurdering er kø-arbeid: gå rett til neste som venter på samme kurs.
  const queue = await loadTeacherAssignmentQueue(
    client,
    textValue(formData, "courseRunId"),
  );
  const next = queue.find(
    (item) => item.status === "submitted" && item.submissionId !== submissionId,
  );
  redirect(
    next
      ? `${listPath}/${next.submissionId}?notice=neste`
      : `${listPath}?notice=ko-tom`,
  );
}
