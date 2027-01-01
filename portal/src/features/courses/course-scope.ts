import type { SupabaseClient } from "@supabase/supabase-js";
import { notFound, redirect } from "next/navigation";

import { loadStudentIdentity } from "@/features/content/student-data";

import {
  COURSE_SCOPE_PARAM,
  MY_COURSES_PATH,
  courseScopeRedirect,
} from "./my-courses";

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

/**
 * En kursside uten læringsløp: kurset er ikke publisert, eller ikke
 * studentens. Kursets egen side eier forklaringen («Innholdet er ikke
 * publisert ennå») og 404-en, så alle kurssidene svarer likt som Hjem og
 * ingen ender på «Du har ikke tilgang».
 */
export function courseNotReady(
  query: Readonly<Record<string, string | string[] | undefined>>,
): never {
  const scoped = query[COURSE_SCOPE_PARAM];
  if (typeof scoped === "string" && scoped) {
    redirect(`${MY_COURSES_PATH}/${encodeURIComponent(scoped)}`);
  }
  notFound();
}
