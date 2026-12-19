"use server";

import { redirect } from "next/navigation";

import { LOGIN_PATH } from "@/features/access/session";
import { isDemoMode } from "@/lib/supabase/environment";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function signOutAction(): Promise<never> {
  const client = await createSupabaseServerClient();
  await client.auth.signOut();
  redirect(isDemoMode() ? "/" : LOGIN_PATH);
}
