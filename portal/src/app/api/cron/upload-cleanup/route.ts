import { cleanupOrphanedUploads } from "@/features/assessment/assignments/orphan-cleanup";
import { rejectCronRequest } from "@/lib/cron-auth";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { isDemoMode } from "@/lib/supabase/environment";

export const dynamic = "force-dynamic";

/**
 * Sletter filer i innleveringsmappene som er eldre enn et døgn og aldri ble
 * registrert i media_assets. Kjøres én gang i døgnet fra vercel.json.
 */
export async function GET(request: Request): Promise<Response> {
  const rejected = rejectCronRequest(request, "upload-cleanup");
  if (rejected) return rejected;

  // Demoen deler database og lagring med produktsiden fram til lansering, og
  // skal aldri slette filer der.
  if (isDemoMode()) {
    return new Response(null, { status: 204 });
  }

  try {
    const result = await cleanupOrphanedUploads(createSupabaseAdminClient());
    return Response.json(result);
  } catch (error) {
    console.error(
      "Opprydding av uregistrerte innleveringsfiler stoppet",
      error instanceof Error ? error.message : error,
    );
    return new Response("Cleanup failed", { status: 500 });
  }
}
