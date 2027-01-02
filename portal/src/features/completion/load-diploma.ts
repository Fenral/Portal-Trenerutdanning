import type { SupabaseClient } from "@supabase/supabase-js";

import { createSupabaseAdminClient } from "@/lib/supabase/admin";

import type { DiplomaCardData } from "./diploma-card-data";
import { type CertificateRecord, ensureDiplomaStored } from "./diploma-storage";

/**
 * Diplomet for påmeldingen med en kortlivet nedlastingslenke, eller null.
 * Påmeldingen er nøkkelen, ikke kurset: en kurslærer eller administrator som
 * selv tar kurset, har lov til å lese de andres diplomer også.
 */
export async function loadDiploma(
  client: SupabaseClient,
  enrollmentId: string,
): Promise<DiplomaCardData | null> {
  const certificates = await client
    .from("certificates")
    .select(
      "id,course_run_id,certificate_number,template_version,display_name,course_title,completed_on,storage_path,sha256",
    )
    .eq("enrollment_id", enrollmentId)
    .order("completed_on", { ascending: false })
    .limit(1);

  if (certificates.error) throw new Error(certificates.error.message);

  const certificate = (certificates.data ?? [])[0] as
    CertificateRecord | undefined;
  if (!certificate) return null;

  const stored = await ensureDiplomaStored(
    createSupabaseAdminClient(),
    certificate,
  );
  const signedUrl = await client.storage
    .from("certificates")
    .createSignedUrl(stored.path, 60 * 15, {
      download: `Diplom-${certificate.certificate_number}.pdf`,
    });
  if (signedUrl.error) throw new Error(signedUrl.error.message);

  return {
    displayName: certificate.display_name,
    courseTitle: certificate.course_title,
    completedOnLabel: new Intl.DateTimeFormat("nb-NO", {
      day: "numeric",
      month: "long",
      year: "numeric",
      timeZone: "UTC",
    }).format(new Date(`${certificate.completed_on}T12:00:00Z`)),
    certificateNumber: certificate.certificate_number,
    downloadUrl: signedUrl.data.signedUrl,
  };
}
