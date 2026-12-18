import { withCourseScope } from "@/features/courses/my-courses";

import type { CourseSessionInfo } from "./course-timeline-data";

/** Lenke til én samlings egen side, med kursvalget i URL-en for skallet. */
export function sessionPageHref(
  sessionId: string,
  courseRunId?: string | null,
): string {
  return withCourseScope(
    `/student/sessions/${encodeURIComponent(sessionId)}`,
    courseRunId ?? null,
  );
}

export type SessionTiming = "past" | "ongoing" | "next" | "upcoming";

const DAY_MS = 24 * 60 * 60 * 1000;

const OSLO_DAY = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Europe/Oslo",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

/** Hele dager mellom to tidspunkt, regnet på kalenderdato i Oslo. */
function calendarDaysBetween(from: Date, to: Date): number {
  const a = Date.parse(`${OSLO_DAY.format(from)}T00:00:00Z`);
  const b = Date.parse(`${OSLO_DAY.format(to)}T00:00:00Z`);
  return Math.round((b - a) / DAY_MS);
}

export type SessionTimingView = Readonly<{
  timing: SessionTiming;
  /** Kort tekst til merkelappen: «Om 12 dager», «I gang», «Gjennomført». */
  label: string;
}>;

/**
 * Hvor samlingen står i tid. Bare den første kommende samlingen er «neste»,
 * så oversikten peker ut én rad.
 */
export function sessionTimings(
  sessions: readonly CourseSessionInfo[],
  now: Date,
): ReadonlyMap<string, SessionTimingView> {
  const result = new Map<string, SessionTimingView>();
  let nextFound = false;

  for (const session of sessions) {
    const startsAt = session.startsAt ? new Date(session.startsAt) : null;
    const endsAt = session.endsAt ? new Date(session.endsAt) : null;
    if (!startsAt || !endsAt) {
      result.set(session.id, { timing: "upcoming", label: "Kommer" });
      continue;
    }
    if (endsAt.getTime() <= now.getTime()) {
      result.set(session.id, { timing: "past", label: "Gjennomført" });
      continue;
    }
    if (startsAt.getTime() <= now.getTime()) {
      nextFound = true;
      result.set(session.id, { timing: "ongoing", label: "I gang nå" });
      continue;
    }
    const days = calendarDaysBetween(now, startsAt);
    const label =
      days <= 0 ? "I dag" : days === 1 ? "I morgen" : `Om ${days} dager`;
    result.set(session.id, {
      timing: nextFound ? "upcoming" : "next",
      label,
    });
    nextFound = true;
  }

  return result;
}

/**
 * Samlingsnummer slik pensumruta teller: ungdomsdriven får ikke nummer, så
 * «Før samling 2» og samlingssiden snakker om samme samling.
 */
export function sessionNumbers(
  sessions: readonly CourseSessionInfo[],
): ReadonlyMap<string, number> {
  const numbers = new Map<string, number>();
  let counter = 0;
  for (const session of sessions) {
    if (session.isYouthDrive) continue;
    counter += 1;
    numbers.set(session.id, counter);
  }
  return numbers;
}

type ResourceLike = Readonly<{ title: string; mimeType: string }>;

/** Presentasjonen er fila deltakerne ser etter først. */
export function isPresentation(resource: ResourceLike): boolean {
  return (
    resource.mimeType.includes("presentation") ||
    resource.mimeType.includes("powerpoint") ||
    /presentasjon|lysark|slides/i.test(resource.title)
  );
}

export function splitPresentations<Resource extends ResourceLike>(
  resources: readonly Resource[],
): Readonly<{ presentations: Resource[]; other: Resource[] }> {
  return {
    presentations: resources.filter(isPresentation),
    other: resources.filter((resource) => !isPresentation(resource)),
  };
}

const MONTH_SHORT = new Intl.DateTimeFormat("nb-NO", {
  timeZone: "Europe/Oslo",
  month: "short",
});
const DAY_NUMBER = new Intl.DateTimeFormat("nb-NO", {
  timeZone: "Europe/Oslo",
  day: "numeric",
});

/** Datoflisa i oversikten: «24–26» over «apr». */
export function sessionDateTile(
  session: CourseSessionInfo,
): Readonly<{ days: string; month: string }> | null {
  if (!session.startsAt || !session.endsAt) return null;
  const startsAt = new Date(session.startsAt);
  const endsAt = new Date(session.endsAt);
  const strip = (value: string) => value.replace(/\.$/, "");
  const startDay = strip(DAY_NUMBER.format(startsAt));
  const endDay = strip(DAY_NUMBER.format(endsAt));
  const startMonth = strip(MONTH_SHORT.format(startsAt));
  const endMonth = strip(MONTH_SHORT.format(endsAt));
  const sameDay = OSLO_DAY.format(startsAt) === OSLO_DAY.format(endsAt);

  if (sameDay) return { days: startDay, month: startMonth };
  if (startMonth === endMonth) {
    return { days: `${startDay}–${endDay}`, month: startMonth };
  }
  return { days: `${startDay}–${endDay}`, month: `${startMonth}–${endMonth}` };
}

/** Stien til «Felles for kurset» under /student/sessions/. */
export const SHARED_FILES_ID = "felles";
