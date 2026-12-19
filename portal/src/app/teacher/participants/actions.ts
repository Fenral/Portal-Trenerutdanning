"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import {
  attendanceReturnPath,
  hasSessionStarted,
  parseAttendanceBatch,
  withNotice,
} from "@/features/attendance/batch";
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

function revalidateAttendance() {
  revalidatePath("/teacher/participants", "layout");
  revalidatePath("/teacher/sessions", "layout");
  revalidatePath("/teacher/attendance");
  revalidatePath("/teacher");
  revalidatePath("/student", "layout");
}

/**
 * Oppmøte føres ikke for samlinger som ikke har startet (sperret i
 * grensesnittet, og her). DB-funksjonen sperrer ikke selv: demo- og
 * testdata fører fremtidige samlinger direkte.
 */
async function sessionsHaveStarted(
  client: Awaited<ReturnType<typeof createSupabaseServerClient>>,
  sessionIds: readonly string[],
): Promise<boolean> {
  const result = await client
    .from("course_sessions")
    .select("id,starts_at")
    .in("id", [...new Set(sessionIds)]);
  if (result.error) return false;
  const now = new Date();
  const rows = (result.data ?? []) as { id: string; starts_at: string }[];
  return rows.every((row) => hasSessionStarted(row.starts_at, now));
}

/**
 * Lagrer mange oppmøterader med én knapp: hele samlingen (Oppmøte-siden og
 * samlingssiden) eller alle samlingene til én deltaker. Hver rad går
 * gjennom `record_attendance`, som avgjør tilgangen per rad.
 */
export async function recordAttendanceBatchAction(
  formData: FormData,
): Promise<never> {
  const returnRaw = formData.get("returnPath");
  const back = attendanceReturnPath(
    typeof returnRaw === "string" ? returnRaw : "",
    "/teacher/attendance",
  );

  const parsed = parseAttendanceBatch(formData);
  if (!parsed.ok) redirect(withNotice(back, "invalid-attendance"));

  const client = await createSupabaseServerClient();
  if (
    !(await sessionsHaveStarted(
      client,
      parsed.entries.map((entry) => entry.sessionId),
    ))
  ) {
    redirect(withNotice(back, "attendance-not-started"));
  }

  let saved = 0;
  for (const entry of parsed.entries) {
    const result = await client.rpc("record_attendance", {
      target_enrollment_id: entry.enrollmentId,
      target_session_id: entry.sessionId,
      target_planned_minutes: entry.plannedMinutes,
      target_present_minutes: entry.presentMinutes,
      target_reason: "Registrert etter samling",
      target_absence_note: entry.absenceNote,
    });
    if (result.error) {
      if (saved > 0) revalidateAttendance();
      redirect(
        withNotice(back, saved > 0 ? "attendance-partial" : "attendance-error"),
      );
    }
    saved += 1;
  }

  revalidateAttendance();
  redirect(withNotice(back, "attendance-saved"));
}
