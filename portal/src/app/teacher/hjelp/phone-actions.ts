"use server";

import { revalidatePath } from "next/cache";

import { createSupabaseServerClient } from "@/lib/supabase/server";

export type PhoneState = Readonly<{
  status: "idle" | "saved" | "error";
  message: string | null;
  /** Det som ble skrevet, så feltet ikke tømmes når nummeret er feil. */
  value: string;
}>;

/** Databasen avgjør hvem som får lagre, og hvordan et nummer ser ut. */
export async function savePhoneAction(
  _previous: PhoneState,
  formData: FormData,
): Promise<PhoneState> {
  const value = String(formData.get("phone") ?? "").trim();
  const client = await createSupabaseServerClient();
  const { error } = await client.rpc("set_own_phone", { target_phone: value });
  if (error) {
    return {
      status: "error",
      message:
        error.message === "PHONE_INVALID"
          ? "Skriv nummeret med bare tall, for eksempel 912 34 567."
          : "Nummeret ble ikke lagret. Prøv igjen.",
      value,
    };
  }
  revalidatePath("/teacher/hjelp");
  return {
    status: "saved",
    message: value ? "Nummeret er lagret." : "Nummeret er fjernet.",
    value,
  };
}
