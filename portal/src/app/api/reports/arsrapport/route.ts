import { notFound, redirect } from "next/navigation";

import { isAdministrator } from "@/features/access/require-administrator";
import { loadCoursePortfolio } from "@/features/courses/portfolio";
import {
  buildAnnualReport,
  parseAnnualQuery,
} from "@/features/reporting/annual-report";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";

/**
 * Årsrapporten som én Excel-fil: `?ar=2026`, og valgfritt `niva=T1` og
 * `innhold=sammendrag|statistikk|fullforing|deltakere|nif` (flere ganger).
 * Uten valg er alt med. Kun administrator.
 */
export async function GET(request: Request) {
  const client = await createSupabaseServerClient();
  const {
    data: { user },
  } = await client.auth.getUser();
  const admin = createSupabaseAdminClient();
  if (!user || !(await isAdministrator(user.id, admin))) notFound();

  const report = await buildAnnualReport(
    admin,
    client,
    await loadCoursePortfolio(admin),
    parseAnnualQuery(new URL(request.url).searchParams),
    new Date(),
  );
  // Valget ga ingen kurs: tilbake til siden, som sier det.
  if (!report) redirect("/admin/reports?ingen=1");

  return new Response(new Blob([report.body]), {
    headers: {
      "Cache-Control": "private, no-store",
      "Content-Disposition": `attachment; filename="${report.filename}"`,
      "Content-Length": String(report.body.byteLength),
      "Content-Type":
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    },
  });
}
