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
import { loadSettledEnrollmentIds } from "@/features/reporting/completed";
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
  const courseRunIds = selection.selected.map((course) => course.id);
  const [matrixCourses, settled] = await Promise.all([
    loadMatrixCourses(client, courseRunIds),
    loadSettledEnrollmentIds(admin, courseRunIds),
  ]);
  const matrix = buildCompletionMatrix(matrixCourses, selection.labels, {
    onlyMissing: selection.onlyMissing,
    detail: selection.detail,
    settled,
  });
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
