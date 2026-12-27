"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";

import { createSupabaseServerClient } from "@/lib/supabase/server";

export type DeadlineFormState = Readonly<{ message: string | null }>;

const ERRORS: Readonly<Record<string, string>> = {
  ATTEMPT_DEADLINES_ORDER_INVALID:
    "Fristene må komme i rekkefølge: forsøk 1, så 2, så 3.",
  ATTEMPT_DEADLINES_ENROLLMENT_INVALID:
    "Deltakeren er ikke lenger aktiv på kurset.",
  ATTEMPT_DEADLINES_FORBIDDEN: "Bare utdanningsansvarlig kan endre fristene.",
};

const Dates = z.array(z.iso.date()).length(3);

/** Rettighetene kontrolleres i databasen (`set_attempt_deadlines`). */
export async function saveDeadlinesAction(
  _previous: DeadlineFormState,
  formData: FormData,
): Promise<DeadlineFormState> {
  const courseRunId = z.guid().safeParse(formData.get("courseRunId"));
  const enrollment = formData.get("enrollmentId");
  const enrollmentId = enrollment ? z.guid().safeParse(enrollment) : null;
  if (!courseRunId.success || (enrollmentId && !enrollmentId.success)) {
    return { message: "Skjemaet kunne ikke leses. Last siden på nytt." };
  }

  const deadlines = [];
  for (const activityId of formData.getAll("activityId")) {
    const dates = Dates.safeParse(formData.getAll(`dates-${activityId}`));
    if (!dates.success) return { message: "Fyll ut alle datoene." };
    deadlines.push({ activityId, dates: dates.data });
  }

  const client = await createSupabaseServerClient();
  const { error } = await client.rpc("set_attempt_deadlines", {
    target_course_run_id: courseRunId.data,
    target_enrollment_id: enrollmentId?.data ?? null,
    target_deadlines: deadlines,
  });
  if (error) {
    return {
      message: ERRORS[error.message] ?? "Fristene ble ikke lagret. Prøv igjen.",
    };
  }

  // Fristene vises på sider i alle tre roller.
  revalidatePath("/", "layout");
  redirect(
    `/admin/courses/${courseRunId.data}/frister?${new URLSearchParams({
      ...(enrollmentId ? { deltaker: enrollmentId.data } : {}),
      notice: "lagret",
    })}`,
  );
}
