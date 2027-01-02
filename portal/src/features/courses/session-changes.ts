import { defaultPlannedMinutes } from "@/features/attendance/hours";

import { HOURS_MESSAGE, osloTimestamp } from "./create-from-draft";
import { sessionHours, suggestedHours, type SessionDraft } from "./season";

export type SessionInput = Readonly<{
  title: string;
  startsAt: string;
  endsAt: string;
  location: string | null;
  type: "regular" | "youth_drive";
  required: boolean;
  /** Timene samlingen teller i oppmøtet. Null = ikke satt. */
  hours?: number | null;
}>;

export type SessionRecord = SessionInput &
  Readonly<{ id: string; contact?: string | null }>;

export type SessionNotice = Readonly<{ title: string; body: string }>;

const osloParts = new Intl.DateTimeFormat("sv-SE", {
  timeZone: "Europe/Oslo",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
});

function dateAndTime(value: string): [string, string] {
  const [date, time] = osloParts.format(new Date(value)).split(" ");
  return [date, time];
}

/** Timene samlingen teller nå, satt eller etter standardregelen. */
export function currentHours(session: SessionInput): number {
  return (
    session.hours ??
    defaultPlannedMinutes(session.startsAt, session.endsAt) / 60
  );
}

/** Lagret samling som skjemaverdier i norsk tid. */
export function sessionDraftFrom(
  session: SessionInput & Readonly<{ contact?: string | null }>,
): SessionDraft {
  const [startsOn, startsAt] = dateAndTime(session.startsAt);
  const [endsOn, endsAt] = dateAndTime(session.endsAt);
  const times = { startsOn, startsAt, endsOn, endsAt };
  // Uten satte timer viser feltet det samlingen teller i dag. Er det også
  // forslaget, følger feltet datoene videre.
  const hours = currentHours(session);
  return {
    title: session.title,
    ...times,
    ...(session.hours || hours !== suggestedHours(times)
      ? { hours: String(hours) }
      : {}),
    location: session.location ?? "",
    contact: session.contact ?? "",
    type: session.type,
    required: session.required,
  };
}

export function validateSession(
  draft: SessionDraft,
):
  | Readonly<{ ok: true; value: SessionInput }>
  | Readonly<{ ok: false; message: string }> {
  const title = draft.title.trim();
  if (title.length < 2 || title.length > 120) {
    return { ok: false, message: "Skriv en tittel på 2–120 tegn." };
  }
  if (!draft.startsOn || !draft.startsAt || !draft.endsAt) {
    return { ok: false, message: "Fyll inn dato og klokkeslett." };
  }
  const startsAt = osloTimestamp(draft.startsOn, draft.startsAt);
  const endsAt = osloTimestamp(draft.endsOn || draft.startsOn, draft.endsAt);
  if (new Date(endsAt) <= new Date(startsAt)) {
    return { ok: false, message: "Samlingen slutter før den starter." };
  }
  const hours = sessionHours(draft);
  if (!hours) return { ok: false, message: HOURS_MESSAGE };
  const location = draft.location.trim();
  if (location.length === 1 || location.length > 160) {
    return { ok: false, message: "Stedet må ha 2–160 tegn." };
  }
  return {
    ok: true,
    value: {
      title,
      startsAt,
      endsAt,
      location: location || null,
      type: draft.type,
      required: draft.required,
      hours,
    },
  };
}

const longDate = new Intl.DateTimeFormat("nb-NO", {
  timeZone: "Europe/Oslo",
  weekday: "long",
  day: "numeric",
  month: "long",
  year: "numeric",
});

function when(session: SessionInput): string {
  const [startDay, startTime] = dateAndTime(session.startsAt);
  const [endDay, endTime] = dateAndTime(session.endsAt);
  const from = longDate.format(new Date(session.startsAt));
  return startDay === endDay
    ? `${from} kl. ${startTime}–${endTime}`
    : `${from} kl. ${startTime} til ${longDate.format(new Date(session.endsAt))} kl. ${endTime}`;
}

function facts(session: SessionInput): string {
  return [
    `Tid: ${when(session)}`,
    ...(session.location ? [`Sted: ${session.location}`] : []),
  ].join("\n");
}

/** Tavletitler er høyst 120 tegn, og samlingsnavnet kan være like langt. */
function shortTitle(title: string): string {
  return title.length > 90 ? `${title.slice(0, 89)}…` : title;
}

/**
 * Beskjeden deltakerne får på tavla. Null når ingenting de må vite om er
 * endret (bare tittel eller type), eller når samlingen allerede er over.
 */
export function changeNotice(
  before: SessionInput | null,
  after: SessionInput,
  now: Date,
): SessionNotice | null {
  if (new Date(after.endsAt) <= now) return null;
  if (!before) {
    return {
      title: `Ny samling: ${shortTitle(after.title)}`,
      body: facts(after),
    };
  }

  const timeChanged =
    Date.parse(before.startsAt) !== Date.parse(after.startsAt) ||
    Date.parse(before.endsAt) !== Date.parse(after.endsAt);
  const placeChanged = (before.location ?? "") !== (after.location ?? "");
  if (!timeChanged && !placeChanged) return null;

  const what =
    timeChanged && placeChanged
      ? "Ny tid og nytt sted"
      : timeChanged
        ? "Ny tid"
        : "Nytt sted";
  const previously = [
    ...(timeChanged ? [when(before)] : []),
    ...(placeChanged && before.location ? [before.location] : []),
  ].join(", ");
  return {
    title: `${what}: ${shortTitle(after.title)}`,
    body: facts(after) + (previously ? `\n\nTidligere: ${previously}` : ""),
  };
}

export function cancelNotice(
  session: SessionInput,
  reason: string,
): SessionNotice {
  return {
    title: `Avlyst: ${shortTitle(session.title)}`,
    body: `Samlingen ${when(session)} er avlyst.${reason ? `\n\n${reason}` : ""}`,
  };
}

const ERRORS: Readonly<Record<string, string>> = {
  COURSE_SESSION_LIMIT_REACHED: "Et kurs kan ha høyst 24 samlinger.",
  COURSE_SESSION_NOT_FOUND: "Samlingen finnes ikke lenger. Last siden på nytt.",
  COURSE_SESSION_ALREADY_STARTED:
    "Samlingen har startet og kan ikke avlyses. Er datoen feil, rett den først.",
  COURSE_SESSION_LAST:
    "Kurset må ha minst én obligatorisk samling. Legg til den nye før du avlyser denne.",
};

export function sessionErrorMessage(code: string): string {
  return ERRORS[code] ?? "Endringen ble ikke lagret. Prøv igjen.";
}
