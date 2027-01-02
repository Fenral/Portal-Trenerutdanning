import type { User } from "@supabase/supabase-js";

/**
 * Øk versjonen når innholdet i personvernerklæringen endres på en måte
 * brukerne må få se. Alle blir da bedt om å lese den på nytt ved neste besøk.
 */
export const PRIVACY_VERSION = "2027-01-02";

export const PRIVACY_PATH = "/personvern";
export const PRIVACY_ACCEPT_PATH = "/personvern/godta";

/** Lagres i `app_metadata`, som bare serveren kan skrive. */
export function hasAcceptedPrivacy(user: Pick<User, "app_metadata">): boolean {
  return user.app_metadata?.privacy_accepted_version === PRIVACY_VERSION;
}
