import { notFound } from "next/navigation";

import { isAdministrator } from "@/features/access/require-administrator";
import {
  filterParticipants,
  loadParticipantEntries,
  parseParticipantFilters,
  participantArchiveTable,
} from "@/features/people/participant-overview";
import { generateReportWorkbook } from "@/features/reporting/export-excel";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";

/** Deltakerarkivet som Excel, med samme filtre som siden. */
export async function GET(request: Request) {
  const client = await createSupabaseServerClient();
  const {
    data: { user },
  } = await client.auth.getUser();
  const admin = createSupabaseAdminClient();
  if (!user || !(await isAdministrator(user.id, admin))) notFound();

  const filters = parseParticipantFilters(new URL(request.url).searchParams);
  const body = generateReportWorkbook(
    participantArchiveTable(
      filterParticipants(await loadParticipantEntries(admin), filters),
      filters,
      new Date(),
    ),
  );

  return new Response(new Blob([body]), {
    headers: {
      "Cache-Control": "private, no-store",
      "Content-Disposition": `attachment; filename="deltakerarkiv-${filters.year ?? "alle-ar"}.xlsx"`,
      "Content-Length": String(body.byteLength),
      "Content-Type":
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    },
  });
}
