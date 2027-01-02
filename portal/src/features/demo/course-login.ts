import { redirect } from "next/navigation";

import { isDemoMode } from "@/lib/supabase/environment";

/** Demodeltakeren som går på hvert av kursene demomenyen kan vise. */
const COURSE_LOGINS: Readonly<Record<string, string>> = {
  // Trener 1 · Fana GK
  "b1010000-0000-0000-0000-000000000005": "student-marius&niva=1",
  // Trener 2 · 2026
  "b1020000-0000-0000-0000-000000000001": "student-t2&niva=2",
  // Trener 3: midt i, før start og fullført
  "b1030000-0000-0000-0000-000000000001": "student-selma",
  "b1030000-0000-0000-0000-000000000002": "student-for",
  "b1030000-0000-0000-0000-000000000003": "student-ferdig",
};

export function demoCourseLoginHref(
  demoMode: boolean,
  courseRunId: string | undefined,
): string | null {
  const alias = demoMode && courseRunId ? COURSE_LOGINS[courseRunId] : null;
  return alias ? `/test-login?as=${alias}` : null;
}

/**
 * Hvert nivå i demoen er en egen demobruker. Etter et bytte peker tilbake-
 * knappen, andre faner og lagrede lenker på kurset til den forrige brukeren,
 * og endte i «Du har ikke tilgang til dette kurset». I demoen byttes det i
 * stedet til deltakeren som går på kurset. Kalles bare når den innloggede
 * ikke er påmeldt; utenfor demoen skjer ingenting.
 */
export function switchToDemoParticipant(courseRunId: string | undefined): void {
  const href = demoCourseLoginHref(isDemoMode(), courseRunId);
  if (href) redirect(href);
}
