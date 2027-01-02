"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import {
  findRegisteredLocation,
  loadLocationRegister,
} from "@/features/locations/register";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export type CourseFormState = Readonly<{
  message: string | null;
  /** Det som ble skrevet, så feltene ikke tømmes ved feil. */
  title?: string;
  location?: string;
  reason?: string;
}>;

const messages: Readonly<Record<string, string>> = {
  COURSE_RUN_CANCELLED: "Kurset er alt avlyst.",
  COURSE_RUN_ENDED: "Kurset er over, og kan ikke avlyses.",
  COURSE_RUN_INVALID:
    "Navn og kurssted må ha mellom 2 og 120 tegn. Trener 1 må ha kurssted.",
};

function text(formData: FormData, name: string): string {
  const value = formData.get(name);
  return typeof value === "string" ? value.trim() : "";
}

/** Databasefunksjonene avviser alle andre enn administrator. */
export async function saveCourseAction(
  _previous: CourseFormState,
  formData: FormData,
): Promise<CourseFormState> {
  const courseRunId = text(formData, "courseRunId");
  const title = text(formData, "title");
  const location = text(formData, "location");
  const client = await createSupabaseServerClient();
  // Et kjent sted tar med adressen og punktet på kartet.
  const registered = location
    ? findRegisteredLocation(
        await loadLocationRegister(createSupabaseAdminClient()),
        location,
      )
    : null;
  const { data, error } = await client.rpc("update_course_run", {
    target_course_run_id: courseRunId,
    target_title: title,
    target_location_name: registered?.name ?? location,
    target_location_address: registered?.address ?? null,
    target_location_lat: registered?.lat ?? null,
    target_location_lng: registered?.lng ?? null,
  });
  if (error) {
    return {
      message: messages[error.message] ?? "Kurset ble ikke lagret. Prøv igjen.",
      title,
      location,
    };
  }
  revalidatePath("/", "layout");
  redirect(
    `/admin/courses/${courseRunId}?notice=${data ? "course-moved" : "course-saved"}`,
  );
}

export async function cancelCourseAction(
  _previous: CourseFormState,
  formData: FormData,
): Promise<CourseFormState> {
  const courseRunId = text(formData, "courseRunId");
  const reason = text(formData, "reason");
  const client = await createSupabaseServerClient();
  const { error } = await client.rpc("cancel_course_run", {
    target_course_run_id: courseRunId,
    target_reason: reason || null,
  });
  if (error) {
    return {
      message: messages[error.message] ?? "Kurset ble ikke avlyst. Prøv igjen.",
      reason,
    };
  }
  revalidatePath("/", "layout");
  redirect(`/admin/courses/${courseRunId}`);
}
