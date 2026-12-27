"use server";

import { revalidatePath } from "next/cache";

import { createSupabaseServerClient } from "@/lib/supabase/server";

export type ReminderState = Readonly<{ error: string | null }>;

export async function setReminderEmailsAction(
  _previous: ReminderState,
  formData: FormData,
): Promise<ReminderState> {
  const client = await createSupabaseServerClient();
  const result = await client.rpc("set_reminder_emails", {
    wants_reminders: formData.get("reminders") === "on",
  });
  if (result.error) return { error: "Valget ble ikke lagret. Prøv igjen." };
  revalidatePath("/student", "layout");
  return { error: null };
}
