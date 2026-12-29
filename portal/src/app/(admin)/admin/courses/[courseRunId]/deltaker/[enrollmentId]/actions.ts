"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";

import {
  buildCompletionMatrix,
  loadMatrixCourses,
  reminderItems,
} from "@/features/reporting/completion-matrix";
import { createSupabaseServerClient } from "@/lib/supabase/server";

/* Databasefunksjonene slipper bare inn administrator, og sjekker at temaet
   hører til kurset. */

function text(formData: FormData, name: string): string {
  const value = formData.get(name);
  return typeof value === "string" ? value.trim() : "";
}

const ERROR_NOTICE: Readonly<Record<string, string>> = {
  ALREADY_SENT: "alt-paminnet",
  REASON: "begrunnelse",
  CONTACT_COURSE_NOT_ENDED: "pagar",
  CONTACT_HAS_ROLE: "rolle",
};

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
  const known = Object.keys(ERROR_NOTICE).find((code) =>
    error?.message.includes(code),
  );
  redirect(
    `/admin/courses/${courseRunId}/deltaker/${enrollmentId}?notice=${
      !error ? notice : known ? ERROR_NOTICE[known] : "feil"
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

/** Minner deltakeren på det som mangler, eller på å logge inn. */
export async function remindAction(formData: FormData): Promise<never> {
  return run(formData, "paminnet", async (client, enrollmentId) => {
    const matrix = buildCompletionMatrix(
      await loadMatrixCourses(client, [text(formData, "courseRunId")]),
      new Map(),
      { onlyMissing: false },
    );
    const { data, error } = await client.rpc("send_reminders", {
      target_items: reminderItems(matrix).filter(
        (item) => item.enrollmentId === enrollmentId,
      ),
    });
    return {
      error: error ?? (data === 0 ? { message: "ALREADY_SENT" } : null),
    };
  });
}

/** Personen har bedt om sletting: kontaktinfoen går, fullføringen står. */
export async function deleteContactAction(formData: FormData): Promise<never> {
  return run(formData, "slettet", async (client, enrollmentId) => {
    if (text(formData, "confirm") !== "on") {
      return { error: { message: "UNCONFIRMED" } };
    }
    const enrollment = await client
      .from("enrollments")
      .select("profile_id")
      .eq("id", enrollmentId)
      .single();
    if (enrollment.error) return enrollment;
    return client.rpc("delete_contact_info", {
      target_profile_id: enrollment.data.profile_id,
    });
  });
}
