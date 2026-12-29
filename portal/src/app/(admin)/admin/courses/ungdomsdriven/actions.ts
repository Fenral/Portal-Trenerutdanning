"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";

import { isAdministrator } from "@/features/access/require-administrator";
import { readWorkbookRows } from "@/features/import/xlsx-reader";
import { readYouthDriveList } from "@/features/import/youth-drive-list";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";

const PATH = "/admin/courses/ungdomsdriven";
const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;

const Year = z.coerce.number().int().min(2000).max(2100);

export type ListRow = Readonly<{
  email: string;
  name: string;
  courseTitle: string | null;
  status: "ny" | "uendret" | "ikke_funnet" | "mangler";
}>;

export type ListPreviewState =
  | Readonly<{ status: "idle" }>
  | Readonly<{ status: "error"; message: string }>
  | Readonly<{
      status: "ready";
      emails: readonly string[];
      rows: readonly ListRow[];
      invalid: number;
    }>;

export type FormState = Readonly<{ message: string | null }>;

type ResultRow = Readonly<{
  email: string;
  display_name: string | null;
  course_title: string | null;
  status: ListRow["status"];
}>;

/** Viser hva lista fører til. Databasen skriver ingenting uten `apply_changes`. */
export async function previewListAction(
  _previous: ListPreviewState,
  formData: FormData,
): Promise<ListPreviewState> {
  const client = await createSupabaseServerClient();
  const {
    data: { user },
  } = await client.auth.getUser();
  // Rollen sjekkes før filen pakkes ut, ikke først i databasen.
  if (!user || !(await isAdministrator(user.id, createSupabaseAdminClient()))) {
    redirect(PATH);
  }

  const year = Year.safeParse(formData.get("year"));
  const file = formData.get("file");
  if (!year.success || !(file instanceof File) || file.size === 0) {
    return { status: "error", message: "Velg en Excel-fil fra Checkin." };
  }
  if (file.size > MAX_UPLOAD_BYTES) {
    return { status: "error", message: "Filen er større enn 10 MB." };
  }

  let list: ReturnType<typeof readYouthDriveList>;
  try {
    list = readYouthDriveList(
      readWorkbookRows(new Uint8Array(await file.arrayBuffer())),
    );
  } catch (error) {
    // Feilene fra leseren er skrevet for administratoren, noen med kode først.
    const raw = error instanceof Error ? error.message : "";
    return { status: "error", message: raw.replace(/^[A-Z_]+:\s*/, "") };
  }
  // En tom liste ville sett ut som om alle har meldt seg av.
  if (list.rows.length === 0) {
    return { status: "error", message: "Filen har ingen påmeldte." };
  }

  const emails = list.rows.map((row) => row.email);
  const { data, error } = await client.rpc("register_youth_drive_list", {
    target_year: year.data,
    target_emails: emails,
  });
  if (error) {
    return { status: "error", message: "Lista kunne ikke leses. Prøv igjen." };
  }
  const nameInFile = new Map(list.rows.map((row) => [row.email, row.name]));
  return {
    status: "ready",
    emails,
    invalid: list.invalid,
    rows: ((data ?? []) as ResultRow[]).map((row) => ({
      email: row.email,
      name: row.display_name ?? nameInFile.get(row.email) ?? "",
      courseTitle: row.course_title,
      status: row.status,
    })),
  };
}

export async function saveListAction(
  _previous: FormState,
  formData: FormData,
): Promise<FormState> {
  const year = Year.safeParse(formData.get("year"));
  const emails = z
    .array(z.string().max(254))
    .min(1)
    .max(5000)
    .safeParse(formData.getAll("email"));
  if (!year.success || !emails.success) {
    return { message: "Mistet forhåndsvisningen. Last opp filen på nytt." };
  }
  const client = await createSupabaseServerClient();
  const { error } = await client.rpc("register_youth_drive_list", {
    target_year: year.data,
    target_emails: emails.data,
    remove_missing: formData.get("removeMissing") === "yes",
    apply_changes: true,
  });
  if (error) return { message: "Lista ble ikke lagret. Prøv igjen." };

  revalidatePath("/", "layout");
  redirect(`${PATH}?aar=${year.data}&notice=liste`);
}

export async function saveAttendanceAction(
  _previous: FormState,
  formData: FormData,
): Promise<FormState> {
  const year = Year.safeParse(formData.get("year"));
  const shown = z.array(z.guid()).safeParse(formData.getAll("enrollmentId"));
  if (!year.success || !shown.success) {
    return { message: "Skjemaet kunne ikke leses. Last siden på nytt." };
  }
  const present = new Set(formData.getAll("present").map(String));
  const client = await createSupabaseServerClient();
  const { error } = await client.rpc("record_youth_drive_attendance", {
    target_year: year.data,
    present_enrollment_ids: shown.data.filter((id) => present.has(id)),
    absent_enrollment_ids: shown.data.filter((id) => !present.has(id)),
  });
  if (error) return { message: "Oppmøtet ble ikke lagret. Prøv igjen." };

  revalidatePath("/", "layout");
  redirect(`${PATH}?aar=${year.data}&notice=oppmote`);
}
