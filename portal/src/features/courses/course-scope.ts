import type { SupabaseClient } from "@supabase/supabase-js";
import { redirect } from "next/navigation";

import { loadStudentIdentity } from "@/features/content/student-data";

import { COURSE_SCOPE_PARAM, courseScopeRedirect } from "./my-courses";

/**
 * Kursavhengige studentsider kaller denne først. Uten ?kurs= omdirigeres
 * siden til seg selv med det aktive kurset (samme regel som skallet), slik at
 * sidefelt, topbar og innhold alltid viser samme kurs. Returnerer kurs-id-en
 * fra URL-en.
 */
export async function requireCourseScope(
  client: SupabaseClient,
  pathname: string,
  query: Readonly<Record<string, string | string[] | undefined>>,
): Promise<string | undefined> {
  const scoped = query[COURSE_SCOPE_PARAM];
  if (typeof scoped === "string" && scoped) return scoped;
  const identity = await loadStudentIdentity(client);
  const target = courseScopeRedirect(pathname, query, identity.courses);
  if (target) redirect(target);
  return undefined;
}
