"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { withTeacherScope } from "@/features/access/teacher-scope";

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
  const detailPath = `/teacher/assignments/${submissionId}`;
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

  revalidatePath(detailPath);
  revalidatePath("/teacher");
  revalidatePath("/student");

  // LÆR-05: vurdering er kø-arbeid. Å bli stående igjen på saken man nettopp
  // har lukket tvinger læreren tilbake til lista for hver eneste innlevering.
  // Neste sak som venter på LÆREREN hentes fra samme kø som /teacher viser.
  const queue = await loadTeacherAssignmentQueue(client);
  const next = queue.find(
    (item) => item.status === "submitted" && item.submissionId !== submissionId,
  );

  if (next) {
    redirect(`/teacher/assignments/${next.submissionId}?notice=neste`);
  }

  // Tom kø: tilbake til oversikten med bekreftelse, ikke til en blank side —
  // for samme kurs, ellers viser /teacher standardkurset.
  const owner = await client
    .from("assignment_submissions")
    .select("course_run_id")
    .eq("id", submissionId)
    .maybeSingle();
  redirect(
    withTeacherScope(
      "/teacher?notice=ko-tom",
      (owner.data?.course_run_id as string | undefined) ?? null,
    ),
  );
}
