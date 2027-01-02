"use server";

import { revalidatePath } from "next/cache";

import { pickUpFailure } from "@/features/courses/pick-up";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export type PickUpState = Readonly<{
  picked: number;
  /** Det som ikke finnes på det nye kurset, og derfor må tas på nytt. */
  leftBehind: readonly Readonly<{ name: string; titles: readonly string[] }>[];
  failed: readonly Readonly<{ name: string; reason: string }>[];
}> | null;

/** Én og én: stopper noe for en deltaker, hentes de andre opp likevel. */
export async function pickUpAction(
  _previous: PickUpState,
  formData: FormData,
): Promise<PickUpState> {
  const courseRunId = String(formData.get("courseRunId") ?? "");
  const enrollmentIds = [
    ...new Set(formData.getAll("enrollmentId").map(String)),
  ];
  // Databasefunksjonen avviser alle andre enn administrator.
  const client = await createSupabaseServerClient();
  const people = await client
    .from("enrollments")
    .select("id,profiles!enrollments_profile_id_fkey(display_name)")
    .in("id", enrollmentIds);
  const names = new Map(
    (people.data ?? []).map((row) => [
      row.id as string,
      (row.profiles as unknown as { display_name: string }).display_name,
    ]),
  );

  let picked = 0;
  const leftBehind: { name: string; titles: readonly string[] }[] = [];
  const failed: { name: string; reason: string }[] = [];
  for (const enrollmentId of enrollmentIds) {
    const name = names.get(enrollmentId) ?? "Deltakeren";
    const result = await client.rpc("pick_up_enrollment", {
      target_enrollment_id: enrollmentId,
      target_course_run_id: courseRunId,
    });
    if (result.error) {
      failed.push({ name, reason: pickUpFailure(result.error.message) });
      continue;
    }
    picked += 1;
    const titles = (result.data ?? []) as string[];
    if (titles.length > 0) leftBehind.push({ name, titles });
  }

  revalidatePath("/admin", "layout");
  revalidatePath("/teacher", "layout");
  revalidatePath("/student", "layout");
  return { picked, leftBehind, failed };
}
