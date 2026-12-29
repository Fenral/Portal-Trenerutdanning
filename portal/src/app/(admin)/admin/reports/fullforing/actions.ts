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
  const matrix = buildCompletionMatrix(
    await loadMatrixCourses(
      client,
      selection.selected.map((course) => course.id),
    ),
    selection.labels,
    { onlyMissing: false },
  );
  const { data, error } = await client.rpc("send_reminders", {
    target_items: reminderItems(matrix),
  });
  redirect(
    `/admin/reports/fullforing?${completionQueryString(selection)}&sendt=${error ? "feil" : data}`,
  );
}
