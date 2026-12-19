"use server";

import { redirect } from "next/navigation";

import { planCheckinPreview } from "@/features/import/checkin-preview";
import { readWorkbookRows } from "@/features/import/xlsx-reader";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { isAdministrator } from "@/features/access/require-administrator";

const pagePath = "/admin/import";

/** Maks filstørrelse før vi i det hele tatt leser innholdet. */
const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;

export type ImportPreviewState =
  | { status: "idle" }
  | { status: "error"; message: string }
  | {
      status: "ready";
      courseRunId: string;
      courseTitle: string;
      fileName: string;
      counts: Record<string, number>;
      payload: string;
      rows: {
        sheetRow: number;
        status: string;
        name: string;
        email: string;
        club: string;
        detail: string;
      }[];
    };

/**
 * Leser opplastet Checkin-fil og viser hva importen VILLE gjort. Ingenting
 * skrives her — forhåndsvisningen skal kunne stoles på nettopp fordi den ikke
 * har bivirkninger.
 */
export async function previewCheckinImportAction(
  _previous: ImportPreviewState,
  formData: FormData,
): Promise<ImportPreviewState> {
  const serverClient = await createSupabaseServerClient();
  const {
    data: { user },
  } = await serverClient.auth.getUser();
  const adminClient = createSupabaseAdminClient();

  if (!user || !(await isAdministrator(user.id, adminClient))) {
    redirect(pagePath);
  }

  const courseRunId = String(formData.get("courseRunId") ?? "").trim();
  const file = formData.get("file");

  if (!courseRunId) {
    return { status: "error", message: "Velg en kursgjennomføring først." };
  }
  if (!(file instanceof File) || file.size === 0) {
    return { status: "error", message: "Velg en Excel-fil fra Checkin." };
  }
  if (file.size > MAX_UPLOAD_BYTES) {
    return {
      status: "error",
      message: "Filen er større enn 10 MB. Last opp originaleksporten.",
    };
  }

  const course = await adminClient
    .from("course_runs")
    .select("id,title")
    .eq("id", courseRunId)
    .maybeSingle();
  if (course.error || !course.data) {
    return { status: "error", message: "Fant ikke kursgjennomføringen." };
  }

  try {
    const sheet = readWorkbookRows(new Uint8Array(await file.arrayBuffer()));
    const plan = await planCheckinPreview(adminClient, courseRunId, sheet);

    return {
      status: "ready",
      courseRunId,
      courseTitle: course.data.title as string,
      fileName: file.name,
      counts: plan.counts,
      // Radene sendes med til bekreftelsessteget, så filen ikke må lagres på
      // serveren. Spec §12: råfilen skal ikke bli liggende.
      payload: JSON.stringify(
        plan.rows
          .filter(
            (row) =>
              row.person && (row.status === "ny" || row.status === "oppdater"),
          )
          .map((row) => ({
            status: row.status,
            displayName: row.person!.displayName,
            email: row.person!.email,
            clubName: row.person!.clubName,
            birthYear: row.person!.birthYear,
            gender: row.person!.gender ?? null,
          })),
      ),
      rows: plan.rows.map((row) => ({
        sheetRow: row.sheetRow,
        status: row.status,
        name: row.person?.displayName ?? "—",
        email: row.person?.email ?? "—",
        club: row.person?.clubName ?? "—",
        detail:
          row.reason ??
          (row.changes.length > 0 ? `Endres: ${row.changes.join(", ")}` : ""),
      })),
    };
  } catch (error) {
    // Feilmeldingene fra parser og planlegger er skrevet for administratoren.
    const raw = error instanceof Error ? error.message : "";
    return {
      status: "error",
      message: raw.includes(":") ? raw.slice(raw.indexOf(":") + 1).trim() : raw,
    };
  }
}

export type ImportCommitState =
  | { status: "idle" }
  | { status: "error"; message: string }
  | { status: "done"; created: number; updated: number; enrolled: number };

/**
 * Gjennomfører importen. Kaller den ene skrivende funksjonen, som selv
 * håndhever administratorrolle og er idempotent — kjører du samme fil igjen,
 * er det ingenting å endre.
 */
export async function commitCheckinImportAction(
  _previous: ImportCommitState,
  formData: FormData,
): Promise<ImportCommitState> {
  if (String(formData.get("confirm") ?? "") !== "yes") {
    return {
      status: "error",
      message: "Kryss av for at du vil gjennomføre importen.",
    };
  }

  const courseRunId = String(formData.get("courseRunId") ?? "").trim();
  const payload = String(formData.get("payload") ?? "");

  let rows: unknown;
  try {
    rows = JSON.parse(payload);
  } catch {
    return {
      status: "error",
      message: "Mistet forhåndsvisningen. Last opp filen på nytt.",
    };
  }

  const client = await createSupabaseServerClient();
  const { data, error } = await client.rpc("commit_checkin_import", {
    target_course_run_id: courseRunId,
    rows,
  });

  if (error) {
    return {
      status: "error",
      message:
        error.message === "IMPORT_FORBIDDEN"
          ? "Du har ikke tilgang til å gjennomføre importen."
          : "Importen ble ikke gjennomført. Prøv igjen.",
    };
  }

  const result = (data ?? {}) as Record<string, number>;
  return {
    status: "done",
    created: result.created ?? 0,
    updated: result.updated ?? 0,
    enrolled: result.enrolled ?? 0,
  };
}
