import { notFound, redirect } from "next/navigation";

import { resolveTestLogin } from "@/features/access/test-login";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { isDemoMode } from "@/lib/supabase/environment";
import { createSupabaseServerClient } from "@/lib/supabase/server";

/**
 * Rollebytte i demoen uten passord: serveren lager en engangs innloggingslenke
 * for demobrukeren og løser den inn med en gang. Demobrukerne trenger dermed
 * ikke et kjent, felles passord, og passordet som står i seed-filen i det
 * offentlige repoet kan byttes ut i den hostede databasen uten at demoen
 * slutter å virke.
 */
export async function GET(request: Request): Promise<never> {
  const resolution = resolveTestLogin(isDemoMode(), () =>
    new URL(request.url).searchParams.get("as"),
  );

  if (resolution.status !== "allowed") {
    notFound();
  }

  const admin = createSupabaseAdminClient();
  const link = await admin.auth.admin.generateLink({
    type: "magiclink",
    email: resolution.email,
  });
  const tokenHash = link.data?.properties?.hashed_token;
  if (link.error || !tokenHash) {
    notFound();
  }

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.auth.verifyOtp({
    type: "magiclink",
    token_hash: tokenHash,
  });

  if (error) {
    notFound();
  }

  redirect(resolution.destination);
}
