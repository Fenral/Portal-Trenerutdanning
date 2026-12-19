"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { createSupabaseServerClient } from "@/lib/supabase/server";

function textValue(formData: FormData, name: string): string {
  const value = formData.get(name);
  return typeof value === "string" ? value.trim() : "";
}

export async function sendReminderAction(formData: FormData): Promise<never> {
  const enrollmentId = textValue(formData, "enrollmentId");
  if (!enrollmentId) redirect("/teacher/participants");
  const detailPath = `/teacher/participants/${enrollmentId}`;

  const client = await createSupabaseServerClient();
  const result = await client.rpc("enqueue_due_reminder", {
    target_enrollment_id: enrollmentId,
  });

  if (result.error) redirect(`${detailPath}?notice=reminder-error`);

  revalidatePath(detailPath);
  redirect(`${detailPath}?notice=reminder-sent`);
}

export async function recordAttendanceAction(
  formData: FormData,
): Promise<never> {
  const enrollmentId = textValue(formData, "enrollmentId");
  const sessionId = textValue(formData, "sessionId");
  const plannedMinutes = Number(textValue(formData, "plannedMinutes"));
  const absenceHours = Number(textValue(formData, "absenceHours"));
  const absenceNote = textValue(formData, "absenceNote");
  const absenceMinutes = absenceHours * 60;
  // Skjemaet fører fravær i hele timer, men databasen kan ha eksakte
  // minutter (f.eks. 210 av 420). Når læreren IKKE har endret timene —
  // typisk for å lagre kun et notat — sender skjemaet eksakt verdi i
  // presentMinutes, slik at avrunding aldri endrer oppmøteprosenten.
  const exactPresent = textValue(formData, "presentMinutes");
  const presentMinutes =
    exactPresent === ""
      ? plannedMinutes - absenceMinutes
      : Number(exactPresent);
  // Kun kjente lærersider som mål for retur; alt annet faller tilbake
  // til deltakerprofilen.
  const returnPath = textValue(formData, "returnPath");
  const detailPath =
    returnPath === "/teacher/sessions" ||
    /^\/teacher\/sessions\/[0-9a-f-]{36}$/i.test(returnPath)
      ? returnPath
      : `/teacher/participants/${enrollmentId}`;

  if (
    !enrollmentId ||
    !sessionId ||
    !Number.isInteger(plannedMinutes) ||
    plannedMinutes <= 0 ||
    !Number.isInteger(absenceHours) ||
    absenceHours < 0 ||
    absenceMinutes > plannedMinutes ||
    !Number.isInteger(presentMinutes) ||
    presentMinutes < 0 ||
    presentMinutes > plannedMinutes ||
    absenceNote.length > 200
  ) {
    redirect(`${detailPath}?notice=invalid-attendance`);
  }

  const client = await createSupabaseServerClient();
  const result = await client.rpc("record_attendance", {
    target_enrollment_id: enrollmentId,
    target_session_id: sessionId,
    target_planned_minutes: plannedMinutes,
    target_present_minutes: presentMinutes,
    target_reason: textValue(formData, "reason") || "Registrert av kurslærer",
    target_absence_note: absenceNote || null,
  });

  if (result.error) redirect(`${detailPath}?notice=attendance-error`);

  revalidatePath(`/teacher/participants/${enrollmentId}`);
  revalidatePath("/teacher/participants");
  revalidatePath("/teacher/sessions", "layout");
  revalidatePath("/student");
  redirect(`${detailPath}?notice=attendance-saved`);
}
