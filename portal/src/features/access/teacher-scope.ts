import { COURSE_SCOPE_PARAM, osloIsoDate } from "@/features/courses/my-courses";

/**
 * Kurskonteksten på lærersidene. Samme mønster som studentens (?kurs= i
 * URL-en, se course-scope.ts): skallet og siden leser samme parameter, og
 * en kursavhengig side uten ?kurs= sendes til seg selv med standardkurset.
 * Rene funksjoner, så de kan brukes både i skallet (klient) og på serveren.
 */

export { COURSE_SCOPE_PARAM };

/** Lærerseksjonene som viser ett kurs; bytte kurs bevarer seksjonen. */
const TEACHER_SECTIONS = [
  "/teacher/courses",
  "/teacher/studieplan",
  "/teacher/course",
  "/teacher/sessions",
  "/teacher/practice",
  "/teacher/eksamen",
  "/teacher/participants",
  "/teacher/attendance",
  "/teacher/tavle",
  "/teacher/inbox",
] as const;

/**
 * Legger ?kurs= på en lærerlenke. Beholder eksisterende parametre og
 * #anker, og erstatter et kurs som allerede står der.
 */
export function withTeacherScope(
  href: string,
  courseRunId: string | null | undefined,
): string {
  if (!courseRunId) return href;
  const hashIndex = href.indexOf("#");
  const hash = hashIndex >= 0 ? href.slice(hashIndex) : "";
  const withoutHash = hashIndex >= 0 ? href.slice(0, hashIndex) : href;
  const queryIndex = withoutHash.indexOf("?");
  const path = queryIndex >= 0 ? withoutHash.slice(0, queryIndex) : withoutHash;
  const params = new URLSearchParams(
    queryIndex >= 0 ? withoutHash.slice(queryIndex + 1) : "",
  );
  params.set(COURSE_SCOPE_PARAM, courseRunId);
  return `${path}?${params.toString()}${hash}`;
}

/**
 * Hvor kursbytteren sender læreren: samme seksjon for det andre kurset.
 * Fra en detaljside (én samling, én deltaker) går den til seksjonens
 * oversikt, fordi detaljen hører til det gamle kurset.
 */
export function switchTeacherCourseHref(
  pathname: string,
  courseRunId: string,
): string {
  const section = TEACHER_SECTIONS.find(
    (base) => pathname === base || pathname.startsWith(`${base}/`),
  );
  return withTeacherScope(section ?? "/teacher", courseRunId);
}

/** Bygger URL-en en side skal omdirigeres til for å bære kurset. */
export function teacherScopeTarget(
  pathname: string,
  query: Readonly<Record<string, string | string[] | undefined>>,
  courseRunId: string,
): string {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value === undefined || key === COURSE_SCOPE_PARAM) continue;
    for (const item of Array.isArray(value) ? value : [value]) {
      params.append(key, item);
    }
  }
  params.set(COURSE_SCOPE_PARAM, courseRunId);
  return `${pathname}?${params.toString()}`;
}

export type TeacherRunRef = Readonly<{
  id: string;
  startsOn: string;
  endsOn: string;
}>;

export type TeacherSessionRef = Readonly<{
  courseRunId: string;
  startsAt: string;
  endsAt: string;
}>;

/**
 * Standardkurset for en lærer uten ?kurs=: kurset med nærmeste samling som
 * pågår eller kommer. Uten kommende samlinger: et kurs som fortsatt er i
 * gang (sluttdato ikke passert), ellers det første i listen (nyeste kull).
 */
export function defaultTeacherRunId(
  runs: readonly TeacherRunRef[],
  sessions: readonly TeacherSessionRef[],
  now: Date,
): string | null {
  if (runs.length === 0) return null;
  const runIds = new Set(runs.map((run) => run.id));
  const nowMs = now.getTime();
  let best: { runId: string; startsMs: number } | null = null;
  for (const session of sessions) {
    if (!runIds.has(session.courseRunId)) continue;
    const endsMs = new Date(session.endsAt).getTime();
    const startsMs = new Date(session.startsAt).getTime();
    if (!Number.isFinite(endsMs) || endsMs < nowMs) continue;
    if (!best || startsMs < best.startsMs) {
      best = { runId: session.courseRunId, startsMs };
    }
  }
  if (best) return best.runId;

  const today = osloIsoDate(now);
  const ongoing = runs.find((run) => run.endsOn >= today);
  return (ongoing ?? runs[0]).id;
}

/** Kurset i ?kurs= hvis læreren har det, ellers standardkurset. */
export function resolveTeacherRunId(
  runs: readonly Readonly<{ id: string }>[],
  requestedRunId: string | null | undefined,
  defaultRunId: string | null,
): string | null {
  if (requestedRunId && runs.some((run) => run.id === requestedRunId)) {
    return requestedRunId;
  }
  return defaultRunId;
}
