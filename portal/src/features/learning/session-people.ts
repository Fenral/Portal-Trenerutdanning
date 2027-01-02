import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";

/** En kurslærer eller underviser, slik deltakerne ser hen. */
export type ContactPerson = Readonly<{
  id: string;
  name: string;
  phone: string | null;
  email: string | null;
}>;

/** En underviser, med svaret på om kontaktinfo kan vises. */
export type SessionLecturer = ContactPerson &
  Readonly<{ contactConsent: boolean }>;

function assertNoQueryError(error: { message: string } | null): void {
  if (error) throw new Error(`SESSION_PEOPLE_QUERY_FAILED:${error.message}`);
}

/** Kurslærerne på kurset. Databasen gir dem bare til noen på kurset. */
export async function loadCourseTeachers(
  client: SupabaseClient,
  courseRunId: string,
): Promise<readonly ContactPerson[]> {
  const { data, error } = await client.rpc("list_course_teachers", {
    target_course_run_id: courseRunId,
  });
  assertNoQueryError(error);
  return (
    (data ?? []) as {
      profile_id: string;
      display_name: string;
      email: string;
      phone: string | null;
    }[]
  ).map((row) => ({
    id: row.profile_id,
    name: row.display_name,
    phone: row.phone,
    email: row.email,
  }));
}

export async function loadSessionLecturers(
  client: SupabaseClient,
  sessionId: string,
): Promise<readonly SessionLecturer[]> {
  const { data, error } = await client
    .from("session_lecturers")
    .select("id,name,phone,email,contact_consent")
    .eq("course_session_id", sessionId)
    .order("created_at");
  assertNoQueryError(error);
  return (data ?? []).map((row) => ({
    id: row.id as string,
    name: row.name as string,
    phone: (row.phone as string | null) ?? null,
    email: (row.email as string | null) ?? null,
    contactConsent: Boolean(row.contact_consent),
  }));
}

/** Norsk mobil eller utenlandsk nummer. Samme krav som i databasen. */
export const PHONE_PATTERN = /^\+?\d[\d ]{6,18}\d$/;

export type LecturerInput = Readonly<{
  name: string;
  contact_consent: boolean;
  phone: string | null;
  email: string | null;
}>;

/**
 * Skjemaet for en underviser, eller null når noe er feil. Uten et ja lagres
 * ikke kontaktinfoen i det hele tatt.
 */
export function parseLecturerInput(
  fields: Readonly<{
    name: string;
    consent: boolean;
    phone: string;
    email: string;
  }>,
): LecturerInput | null {
  const name = fields.name.trim();
  if (name.length < 2 || name.length > 120) return null;
  if (!fields.consent) {
    return { name, contact_consent: false, phone: null, email: null };
  }
  const phone = fields.phone.trim();
  const email = fields.email.trim().toLowerCase();
  if (phone && !PHONE_PATTERN.test(phone)) return null;
  if (email && !z.email().max(254).safeParse(email).success) return null;
  return {
    name,
    contact_consent: true,
    phone: phone || null,
    email: email || null,
  };
}
