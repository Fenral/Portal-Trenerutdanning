import { assertDemoModeTarget } from "@/lib/supabase/environment";

/**
 * Kjøres én gang før serveren tar imot forespørsler. Demo-modus åpner
 * rollebytte uten innlogging, så en feilsatt DEMO_MODE mot et ekte prosjekt
 * skal stoppe oppstart her — ikke oppdages av en bruker.
 */
export function register(): void {
  assertDemoModeTarget();
}
