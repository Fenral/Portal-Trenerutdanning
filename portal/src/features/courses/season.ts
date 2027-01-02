/**
 * Ny sesong: standardverdier for et nytt kurs og forslag når et kurs
 * dupliseres som neste sesong. Rene funksjoner, så skjemaet og testene
 * regner likt.
 */

import { defaultPlannedMinutes } from "@/features/attendance/hours";

export type CourseLevel = "T1" | "T2" | "T3";

export type SessionDraft = {
  title: string;
  startsOn: string;
  startsAt: string;
  endsOn: string;
  endsAt: string;
  location: string;
  /** Kontakten i klubben. Bare kurslærer og administrator ser den. */
  contact: string;
  type: "regular" | "youth_drive";
  required: boolean;
  /**
   * Timene samlingen teller i oppmøtet, slik de står i feltet. Utelatt eller
   * null = ikke rørt, og da følger feltet forslaget når datoene endres.
   */
  hours?: string | null;
  /** Samlingen denne er duplisert fra. Program og presentasjon kopieres. */
  sourceSessionId?: string | null;
};

export const MAX_SESSIONS = 24;

const MS_PER_DAY = 86_400_000;

function parseIsoDate(value: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return null;
  const date = new Date(
    Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])),
  );
  // Date.UTC ruller 2026-13-40 over til en annen dato: sjekk at den står seg.
  return Number.isNaN(date.getTime()) || formatIsoDate(date) !== value
    ? null
    : date;
}

function formatIsoDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

/**
 * Samme dato neste år, flyttet til nærmeste samme ukedag. Samlinger går
 * typisk fredag–søndag, så «22. mai 2026 (fredag)» blir «21. mai 2027
 * (fredag)», ikke lørdag 22. mai. Ugyldig dato gis tilbake som tom tekst.
 */
export function nextSeasonDate(value: string): string {
  const source = parseIsoDate(value);
  if (!source) return "";

  const month = source.getUTCMonth();
  const year = source.getUTCFullYear() + 1;
  // 29. februar finnes ikke neste år: bruk 28.
  const lastDay = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  const target = new Date(
    Date.UTC(year, month, Math.min(source.getUTCDate(), lastDay)),
  );
  let delta = source.getUTCDay() - target.getUTCDay();
  if (delta > 3) delta -= 7;
  if (delta < -3) delta += 7;

  return formatIsoDate(new Date(target.getTime() + delta * MS_PER_DAY));
}

/** Flytter en dato like mange dager som `from` → `to` (bevarer varighet). */
export function shiftDate(value: string, from: string, to: string): string {
  const date = parseIsoDate(value);
  const start = parseIsoDate(from);
  const end = parseIsoDate(to);
  if (!date || !start || !end) return "";
  return formatIsoDate(
    new Date(date.getTime() + (end.getTime() - start.getTime())),
  );
}

/** «Trener 3 · 2026–2027» → «Trener 3 · 2027–2028». Ellers uendret. */
export function nextSeasonTitle(title: string): string {
  return title.replace(/\b(19|20)\d{2}\b/g, (year) => String(Number(year) + 1));
}

/** Kursåret slik resten av portalen viser det (Trener 3 går over to år). */
export function courseYearLabel(level: CourseLevel, startYear: number): string {
  return level === "T3" ? `${startYear}–${startYear + 1}` : String(startYear);
}

/** Årstallet i en ISO-dato, eller null. */
export function yearOf(value: string): number | null {
  return parseIsoDate(value)?.getUTCFullYear() ?? null;
}

/** Høyeste antall timer en samling kan telle. Databasen har samme grense. */
export const MAX_SESSION_HOURS = 99;

/**
 * Forslag til timer i oppmøtet: 7 per dag. En samling på inntil fire timer,
 * som et webinar, teller sin egen lengde.
 */
export function suggestedHours(
  session: Pick<SessionDraft, "startsOn" | "startsAt" | "endsOn" | "endsAt">,
): number {
  const start = parseIsoDate(session.startsOn);
  const end = parseIsoDate(session.endsOn);
  const days =
    start && end
      ? Math.round((end.getTime() - start.getTime()) / MS_PER_DAY) + 1
      : 1;
  if (days > 1) return Math.min(days * 7, MAX_SESSION_HOURS);
  return (
    defaultPlannedMinutes(
      `2000-01-01T${session.startsAt || "09:00"}:00Z`,
      `2000-01-01T${session.endsAt || "16:00"}:00Z`,
    ) / 60
  );
}

/** Det som står i feltet: administratorens tall, eller forslaget. */
export function hoursValue(session: SessionDraft): string {
  // Ungdomsdriven har ikke feltet, og teller ikke i oppmøtet.
  return session.type === "regular" && session.hours != null
    ? session.hours
    : String(suggestedHours(session));
}

/** Timene som hele tall, eller null når feltet ikke kan brukes. */
export function sessionHours(session: SessionDraft): number | null {
  const value = hoursValue(session).trim();
  const hours = /^\d{1,3}$/.test(value) ? Number(value) : 0;
  return hours >= 1 && hours <= MAX_SESSION_HOURS ? hours : null;
}

export function emptySession(position: number): SessionDraft {
  return {
    title: `Samling ${position}`,
    startsOn: "",
    startsAt: "09:00",
    endsOn: "",
    endsAt: "16:00",
    location: "",
    contact: "",
    type: "regular",
    required: true,
  };
}

/**
 * Standard samlingsplan per trinn, slik kursene faktisk går i dag:
 * Trener 1 har to samlinger og en valgfri ungdomsdrevet samling, Trener 2 tre
 * samlinger og Trener 3 seks over to år. Admin kan legge til og fjerne.
 */
export function defaultSessions(level: CourseLevel): SessionDraft[] {
  if (level === "T1") {
    return [
      emptySession(1),
      {
        ...emptySession(2),
        title: "Ungdomsdriven",
        type: "youth_drive",
        required: false,
      },
      { ...emptySession(3), title: "Samling 2" },
    ];
  }
  const count = level === "T2" ? 3 : 6;
  return Array.from({ length: count }, (_, index) => emptySession(index + 1));
}

/** Fyller sted på samlinger som står tomme, når kursstedet velges. */
export function withDefaultLocation(
  sessions: readonly SessionDraft[],
  previous: string,
  next: string,
): SessionDraft[] {
  return sessions.map((session) =>
    session.location === "" || session.location === previous
      ? { ...session, location: next }
      : session,
  );
}

/**
 * Kontakten i klubben gjelder også for samlingene etter i samme klubb, til
 * noe annet skrives der.
 */
export function withContact(
  sessions: readonly SessionDraft[],
  index: number,
  contact: string,
): SessionDraft[] {
  const { contact: previous, location } = sessions[index];
  return sessions.map((session, position) =>
    position === index ||
    (position > index &&
      session.location === location &&
      session.contact === previous)
      ? { ...session, contact }
      : session,
  );
}

export type CourseDraft = {
  templateCode: CourseLevel;
  title: string;
  /** Navnet på et sted i kursstedregisteret, eller "" ved eget sted. */
  locationKey: string;
  /** Fritekst når stedet ikke finnes i registeret. */
  locationName: string;
  startsOn: string;
  endsOn: string;
  /** Kurslærerne som får tilgang til kurset. */
  teacherIds: string[];
  copyLearningPath: boolean;
  sessions: SessionDraft[];
};

export function emptyCourseDraft(level: CourseLevel = "T1"): CourseDraft {
  return {
    templateCode: level,
    title: "",
    locationKey: "",
    locationName: "",
    startsOn: "",
    endsOn: "",
    teacherIds: [],
    copyLearningPath: true,
    sessions: defaultSessions(level),
  };
}

/** Kursstedet slik det lagres: registerets navn eller egen tekst. */
export function draftLocationName(draft: CourseDraft): string {
  return (draft.locationKey || draft.locationName).trim();
}

/** Forslag til navn: «Trener 1 · Oslo GK», «Trener 2 · 2027». */
export function suggestedTitle(
  level: CourseLevel,
  location: string,
  startYear: number | null,
): string {
  const levelName = `Trener ${level.slice(1)}`;
  if (level === "T1" && location) return `${levelName} · ${location}`;
  if (startYear) return `${levelName} · ${courseYearLabel(level, startYear)}`;
  return location ? `${levelName} · ${location}` : levelName;
}

export type SeasonSource = Readonly<{
  templateCode: CourseLevel;
  title: string;
  locationName: string | null;
  startsOn: string;
  endsOn: string;
  teacherIds: readonly string[];
  sessions: readonly Readonly<{
    id?: string;
    title: string;
    startsOn: string;
    startsAt: string;
    endsOn: string;
    endsAt: string;
    location: string | null;
    contact: string | null;
    type: "regular" | "youth_drive";
    required: boolean;
    /** Timene administrator har satt, eller null. */
    hours?: number | null;
  }>[];
}>;

/**
 * «Dupliser som neste sesong»: samme trinn, sted, kurslærere og samlinger,
 * flyttet ett år fram til samme ukedag. Tittelen får neste årstall.
 */
export function nextSeasonDraft(
  source: SeasonSource,
  registerNames: ReadonlySet<string>,
): CourseDraft {
  const location = source.locationName?.trim() ?? "";
  const inRegister = location !== "" && registerNames.has(location);
  const startsOn = nextSeasonDate(source.startsOn);

  return {
    templateCode: source.templateCode,
    title: nextSeasonTitle(source.title),
    locationKey: inRegister ? location : "",
    locationName: inRegister ? "" : location,
    startsOn,
    // Sluttdatoen følger startdatoen, så kurset beholder lengden.
    endsOn: shiftDate(source.endsOn, source.startsOn, startsOn),
    teacherIds: [...source.teacherIds],
    copyLearningPath: true,
    sessions:
      source.sessions.length > 0
        ? source.sessions.map((session) => {
            const sessionStart = nextSeasonDate(session.startsOn);
            return {
              title: session.title,
              startsOn: sessionStart,
              startsAt: session.startsAt,
              endsOn: shiftDate(session.endsOn, session.startsOn, sessionStart),
              endsAt: session.endsAt,
              location: session.location ?? "",
              contact: session.contact ?? "",
              type: session.type,
              required: session.required,
              ...(session.hours ? { hours: String(session.hours) } : {}),
              ...(session.id ? { sourceSessionId: session.id } : {}),
            };
          })
        : defaultSessions(source.templateCode),
  };
}

/** En person på kurslærerlista. */
export type FieldInstructor = Readonly<{
  id: string;
  name: string;
  club: string | null;
  levels: readonly number[];
}>;

/** Kurslærerne som kan holde nivået. */
export function instructorsAt(
  instructors: readonly FieldInstructor[],
  level: CourseLevel,
): FieldInstructor[] {
  return instructors.filter((instructor) =>
    instructor.levels.includes(Number(level.slice(1))),
  );
}
