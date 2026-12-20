import { notFound } from "next/navigation";

import { isAdministrator } from "@/features/access/require-administrator";
import { loadCoursePortfolio } from "@/features/courses/portfolio";
import { generateReportWorkbook } from "@/features/reporting/export-excel";
import { generateReportPdf } from "@/features/reporting/export-pdf";
import {
  courseStatisticsLabel,
  loadTrainerOneStatistics,
  parseTrainerOneQuery,
  selectTrainerOneCourses,
  trainerOneStatisticsTable,
} from "@/features/reporting/t1-statistics";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";

/**
 * Statistikk per nivå som Excel eller PDF: alle kursene i et år
 * (`?ar=2026`, eller `ar=alle`) eller de valgte (`&kurs=<id>&kurs=<id>`).
 * Nivået velges med `niva=T2|T3` (Trener 1 uten). Kun administrator,
 * fordi tallene går på tvers av kurssteder.
 */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const format = url.searchParams.get("format")?.toLowerCase() ?? "xlsx";
  if (format !== "xlsx" && format !== "pdf") notFound();

  const serverClient = await createSupabaseServerClient();
  const {
    data: { user },
  } = await serverClient.auth.getUser();
  const adminClient = createSupabaseAdminClient();
  if (!user || !(await isAdministrator(user.id, adminClient))) notFound();

  const query = parseTrainerOneQuery(url.searchParams);
  const selection = selectTrainerOneCourses(
    await loadCoursePortfolio(adminClient),
    query,
    query.level,
  );
  const multipleYears =
    new Set(selection.selected.map((course) => course.startYear)).size > 1;
  const statistics = await loadTrainerOneStatistics(
    adminClient,
    selection.selected,
    (course) => courseStatisticsLabel(course, multipleYears),
  );
  const table = trainerOneStatisticsTable(statistics, {
    year: selection.year,
    isAll: selection.isAll,
    generatedAt: new Date(),
    level: selection.level,
  });

  const suffix = selection.isAll
    ? "totalt"
    : `${selection.selected.length}-kurs`;
  const filename = `statistikk-trener-${selection.level.slice(1)}-${selection.year ?? "alle"}-${suffix}.${format}`;
  const [body, contentType] =
    format === "xlsx"
      ? [
          generateReportWorkbook(table),
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        ]
      : [await generateReportPdf(table), "application/pdf"];

  return new Response(new Blob([body]), {
    headers: {
      "Cache-Control": "private, no-store",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Content-Length": String(body.byteLength),
      "Content-Type": contentType,
    },
  });
}
