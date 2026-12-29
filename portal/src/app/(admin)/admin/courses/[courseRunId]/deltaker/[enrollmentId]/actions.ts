"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";

import { createSupabaseServerClient } from "@/lib/supabase/server";

/* Databasefunksjonene slipper bare inn administrator, og sjekker at temaet
   hører til kurset. */

function text(formData: FormData, name: string): string {
  const value = formData.get(name);
  return typeof value === "string" ? value.trim() : "";
}

type Result = Readonly<{ error: { message: string } | null }>;

async function run(
  formData: FormData,
  notice: string,
  call: (
    client: Awaited<ReturnType<typeof createSupabaseServerClient>>,
    enrollmentId: string,
  ) => PromiseLike<Result>,
): Promise<never> {
  const ids = z
    .object({ courseRunId: z.guid(), enrollmentId: z.guid() })
    .safeParse({
      courseRunId: text(formData, "courseRunId"),
      enrollmentId: text(formData, "enrollmentId"),
    });
  if (!ids.success) redirect("/admin/courses");
  const { courseRunId, enrollmentId } = ids.data;
  const { error } = await call(
    await createSupabaseServerClient(),
    enrollmentId,
  );
  if (!error) revalidatePath("/", "layout");
  redirect(
    `/admin/courses/${courseRunId}/deltaker/${enrollmentId}?notice=${
      !error ? notice : /REASON/.test(error.message) ? "begrunnelse" : "feil"
    }`,
  );
}

export async function setPensumAction(formData: FormData): Promise<never> {
  const approved = text(formData, "approved") === "true";
  return run(
    formData,
    approved ? "godkjent" : "underkjent",
    (client, enrollmentId) =>
      client.rpc("set_pensum_approval", {
        target_enrollment_id: enrollmentId,
        target_activity_ids: formData.getAll("activityId").map(String),
        target_approved: approved,
        target_reason: text(formData, "reason") || null,
      }),
  );
}

export async function approveAttendanceAction(
  formData: FormData,
): Promise<never> {
  return run(formData, "godkjent", (client, enrollmentId) =>
    client.rpc("set_attendance_completion_override", {
      target_enrollment_id: enrollmentId,
      target_reason: text(formData, "reason"),
    }),
  );
}

export async function clearAttendanceAction(
  formData: FormData,
): Promise<never> {
  return run(formData, "oppmote-fjernet", (client, enrollmentId) =>
    client.rpc("clear_attendance_completion_override", {
      target_enrollment_id: enrollmentId,
    }),
  );
}

export async function sendWelcomeAction(formData: FormData): Promise<never> {
  return run(formData, "epost", (client, enrollmentId) =>
    client.rpc("send_welcome_email", { target_enrollment_id: enrollmentId }),
  );
}
