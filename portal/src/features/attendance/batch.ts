/**
 * Føring av oppmøte for mange rader i én lagring: hele samlingen på
 * Oppmøte-siden og samlingssiden, eller alle samlingene på deltakerprofilen.
 * Rene funksjoner — skjemaet bygges i klienten, tolkes og valideres her, og
 * hver rad lagres med den samme `record_attendance`-RPC-en som før.
 */

const UUID = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

export const ATTENDANCE_NOTE_MAX = 200;

/** Én rad slik den sendes til `record_attendance`. */
export type AttendanceBatchEntry = Readonly<{
  enrollmentId: string;
  sessionId: string;
  plannedMinutes: number;
  presentMinutes: number;
  absenceNote: string | null;
  /** Hvor samlingen er tatt igjen. Da teller den som fullt oppmøte. */
  caughtUpAt: string | null;
}>;

export type AttendanceBatchParse =
  | Readonly<{ ok: true; entries: readonly AttendanceBatchEntry[] }>
  | Readonly<{ ok: false }>;

type FormLike = Readonly<{
  get: (name: string) => FormDataEntryValue | null;
  getAll: (name: string) => FormDataEntryValue[];
}>;

function text(form: FormLike, name: string): string {
  const value = form.get(name);
  return typeof value === "string" ? value.trim() : "";
}

/** Feltnavnet for en rad: `absenceHours.3`. */
export function batchField(name: string, key: string): string {
  return `${name}.${key}`;
}

/**
 * Tolker skjemaet. Hver rad har en nøkkel i `rows`; feltene heter
 * `<navn>.<nøkkel>`. Fravær føres i hele timer. Når timene er urørt sender
 * klienten eksakte minutter i `presentMinutes`, så en lagring av kun notat
 * aldri avrunder bort minutter databasen allerede har.
 */
export function parseAttendanceBatch(form: FormLike): AttendanceBatchParse {
  const keys = form
    .getAll("rows")
    .filter((key): key is string => typeof key === "string" && key !== "");
  if (keys.length === 0 || keys.length > 500) return { ok: false };

  const entries: AttendanceBatchEntry[] = [];
  const seen = new Set<string>();
  for (const key of keys) {
    const enrollmentId = text(form, batchField("enrollmentId", key));
    const sessionId = text(form, batchField("sessionId", key));
    const plannedMinutes = Number(
      text(form, batchField("plannedMinutes", key)),
    );
    const absenceHours = Number(text(form, batchField("absenceHours", key)));
    const exactPresent = text(form, batchField("presentMinutes", key));
    const absenceNote = text(form, batchField("absenceNote", key));
    const caughtUp = text(form, batchField("caughtUp", key)) === "true";
    const caughtUpAt = text(form, batchField("caughtUpAt", key));
    const presentMinutes = caughtUp
      ? plannedMinutes
      : exactPresent === ""
        ? plannedMinutes - absenceHours * 60
        : Number(exactPresent);
    const pair = `${enrollmentId}:${sessionId}`;

    if (
      !UUID.test(enrollmentId) ||
      !UUID.test(sessionId) ||
      seen.has(pair) ||
      !Number.isInteger(plannedMinutes) ||
      plannedMinutes <= 0 ||
      !Number.isInteger(absenceHours) ||
      absenceHours < 0 ||
      absenceHours * 60 > plannedMinutes ||
      !Number.isInteger(presentMinutes) ||
      presentMinutes < 0 ||
      presentMinutes > plannedMinutes ||
      absenceNote.length > ATTENDANCE_NOTE_MAX ||
      (caughtUp && !caughtUpAt) ||
      caughtUpAt.length > ATTENDANCE_NOTE_MAX
    ) {
      return { ok: false };
    }
    seen.add(pair);
    entries.push({
      enrollmentId,
      sessionId,
      plannedMinutes,
      presentMinutes,
      // Notat gir bare mening ved fravær.
      absenceNote:
        presentMinutes < plannedMinutes && absenceNote ? absenceNote : null,
      caughtUpAt: caughtUp ? caughtUpAt : null,
    });
  }
  return { ok: true, entries };
}

/**
 * Hvilken samling Oppmøte-siden åpner: den som pågår, ellers den sist
 * startede, ellers den første kommende.
 */
export function defaultAttendanceSessionId(
  sessions: readonly Readonly<{
    id: string;
    startsAt: string | null;
    endsAt?: string | null;
  }>[],
  now: Date,
): string | null {
  let latestStarted: { id: string; starts: number } | null = null;
  let firstUpcoming: { id: string; starts: number } | null = null;
  for (const session of sessions) {
    const starts = session.startsAt
      ? new Date(session.startsAt).getTime()
      : NaN;
    if (!Number.isFinite(starts)) continue;
    if (starts <= now.getTime()) {
      if (!latestStarted || starts > latestStarted.starts) {
        latestStarted = { id: session.id, starts };
      }
    } else if (!firstUpcoming || starts < firstUpcoming.starts) {
      firstUpcoming = { id: session.id, starts };
    }
  }
  return latestStarted?.id ?? firstUpcoming?.id ?? sessions[0]?.id ?? null;
}

const RETURN_PATHS = [
  /^\/teacher\/attendance$/,
  /^\/teacher\/sessions\/[0-9a-f-]{36}$/i,
  /^\/teacher\/participants\/[0-9a-f-]{36}$/i,
];
const RETURN_PARAMS = ["kurs", "samling"] as const;

/**
 * Bare kjente lærersider er lovlige returadresser, og bare ?kurs= og
 * ?samling= følger med (som uuid). Alt annet faller tilbake på `fallback`.
 */
export function attendanceReturnPath(raw: string, fallback: string): string {
  const [path, search = ""] = raw.split("?", 2);
  if (!RETURN_PATHS.some((pattern) => pattern.test(path))) return fallback;
  const incoming = new URLSearchParams(search);
  const params = new URLSearchParams();
  for (const name of RETURN_PARAMS) {
    const value = incoming.get(name);
    if (value && UUID.test(value)) params.set(name, value);
  }
  const query = params.toString();
  return query ? `${path}?${query}` : path;
}

/** Legger `notice` på en returadresse som kan ha parametre fra før. */
export function withNotice(path: string, notice: string): string {
  return `${path}${path.includes("?") ? "&" : "?"}notice=${notice}`;
}

/** Én rad i skjemaet før lagring. */
export type AttendanceDraftStatus = "unset" | "present" | "absent";

export type AttendanceDraft = Readonly<{
  status: AttendanceDraftStatus;
  /** Hele timer fravær når status er «absent». */
  absenceHours: number;
  /** Læreren har endret noe i raden (status, timer eller notat). */
  touched: boolean;
  /** Timene er endret; ellers sendes eksakte minutter videre. */
  hoursTouched: boolean;
  /** Borte fra samlingen, men tatt igjen på et annet kurs. */
  caughtUp?: boolean;
}>;

export function initialAttendanceDraft(
  row: Readonly<{
    recorded: boolean;
    plannedMinutes: number;
    presentMinutes: number;
    caughtUpAt?: string | null;
  }>,
): AttendanceDraft {
  if (row.recorded && row.caughtUpAt) {
    return {
      status: "absent",
      absenceHours: 0,
      touched: false,
      hoursTouched: false,
      caughtUp: true,
    };
  }
  const hours = Math.max(
    0,
    Math.round((row.plannedMinutes - row.presentMinutes) / 60),
  );
  return {
    status: !row.recorded
      ? "unset"
      : row.presentMinutes < row.plannedMinutes
        ? "absent"
        : "present",
    absenceHours: row.recorded ? hours : 0,
    touched: false,
    hoursTouched: false,
  };
}

/**
 * Velger status. «Fravær» starter på hele samlingen (eller beholder timer
 * som allerede er ført), så ett trykk fører en deltaker som ikke kom.
 */
export function chooseAttendanceStatus(
  draft: AttendanceDraft,
  status: Exclude<AttendanceDraftStatus, "unset">,
  plannedHours: number,
): AttendanceDraft {
  return {
    status,
    absenceHours:
      status === "absent"
        ? draft.absenceHours > 0
          ? draft.absenceHours
          : plannedHours
        : 0,
    touched: true,
    hoursTouched: true,
  };
}

export function setAbsenceHours(
  draft: AttendanceDraft,
  hours: number,
  plannedHours: number,
): AttendanceDraft {
  const clamped = Number.isFinite(hours)
    ? Math.min(plannedHours, Math.max(0, Math.round(hours)))
    : 0;
  return {
    status: "absent",
    absenceHours: clamped,
    touched: true,
    hoursTouched: true,
  };
}

export function setCaughtUp(
  draft: AttendanceDraft,
  caughtUp: boolean,
  plannedHours: number,
): AttendanceDraft {
  return {
    status: "absent",
    absenceHours: caughtUp ? 0 : plannedHours,
    touched: true,
    hoursTouched: true,
    caughtUp,
  };
}

/** Raden skal lagres: læreren har valgt noe og endret noe. */
export function isAttendanceDraftDirty(draft: AttendanceDraft): boolean {
  return draft.touched && draft.status !== "unset";
}
