"use server";

import { redirect } from "next/navigation";

import { requireAdministratorActor } from "@/features/access/accounts/actor";
import { loadCoursePortfolio } from "@/features/courses/portfolio";
import {
  buildCompletionMatrix,
  completionQueryString,
  loadMatrixCourses,
  parseCompletionQuery,
  reminderItems,
  selectCompletionCourses,
} from "@/features/reporting/completion-matrix";
import { loadSettledEnrollmentIds } from "@/features/reporting/completed";
import { createSupabaseServerClient } from "@/lib/supabase/server";

/** Påminnelse til alle i utvalget som mangler noe, regnet ut på nytt nå. */
export async function sendRemindersAction(formData: FormData): Promise<never> {
  const { adminClient } = await requireAdministratorActor();
  const raw = formData.get("query");
  const selection = selectCompletionCourses(
    await loadCoursePortfolio(adminClient),
    parseCompletionQuery(
      new URLSearchParams(typeof raw === "string" ? raw : ""),
    ),
  );
  const client = await createSupabaseServerClient();
  const courseRunIds = selection.selected.map((course) => course.id);
  const [matrixCourses, settled] = await Promise.all([
    loadMatrixCourses(client, courseRunIds),
    loadSettledEnrollmentIds(adminClient, courseRunIds),
  ]);
  // Samme inndeling som siden viser, og ingen påminnelse til dem med diplom.
  const matrix = buildCompletionMatrix(matrixCourses, selection.labels, {
    onlyMissing: false,
    detail: selection.detail,
    settled,
  });
  const { data, error } = await client.rpc("send_reminders", {
    target_items: reminderItems(matrix),
  });
  redirect(
    `/admin/reports/fullforing?${completionQueryString(selection)}&sendt=${error ? "feil" : data}`,
  );
}
