import { notFound } from "next/navigation";

import { isAdministrator } from "@/features/access/require-administrator";
import { loadCoursePortfolio } from "@/features/courses/portfolio";
import {
  buildCompletionMatrix,
  completionMatrixTable,
  loadMatrixCourses,
  parseCompletionQuery,
  selectCompletionCourses,
} from "@/features/reporting/completion-matrix";
import { generateReportWorkbook } from "@/features/reporting/export-excel";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";

/** Fullføringsrapporten som Excel, med samme filtre som siden. */
export async function GET(request: Request) {
  const client = await createSupabaseServerClient();
  const {
    data: { user },
  } = await client.auth.getUser();
  const admin = createSupabaseAdminClient();
  if (!user || !(await isAdministrator(user.id, admin))) notFound();

  const selection = selectCompletionCourses(
    await loadCoursePortfolio(admin),
    parseCompletionQuery(new URL(request.url).searchParams),
  );
  const matrix = buildCompletionMatrix(
    await loadMatrixCourses(
      client,
      selection.selected.map((course) => course.id),
    ),
    selection.labels,
    { onlyMissing: selection.onlyMissing },
  );
  const body = generateReportWorkbook(
    completionMatrixTable(matrix, selection, new Date()),
  );

  return new Response(new Blob([body]), {
    headers: {
      "Cache-Control": "private, no-store",
      "Content-Disposition": `attachment; filename="fullfort-og-mangler-trener-${selection.level.slice(1)}-${selection.year ?? "alle"}.xlsx"`,
      "Content-Length": String(body.byteLength),
      "Content-Type":
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    },
  });
}
