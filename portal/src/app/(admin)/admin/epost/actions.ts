"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";

import { createSupabaseServerClient } from "@/lib/supabase/server";

/** Databasefunksjonen håndhever at bare administrator slipper til. */
export async function resendEmailsAction(formData: FormData): Promise<void> {
  const ids = formData
    .getAll("event")
    .filter((id): id is string => z.guid().safeParse(id).success);
  const client = await createSupabaseServerClient();
  const { data, error } = await client.rpc("resend_emails", {
    target_event_ids: ids,
  });
  revalidatePath("/admin", "layout");
  redirect(
    error
      ? "/admin/epost?notice=feil"
      : `/admin/epost?notice=sendt&antall=${data ?? 0}`,
  );
}
