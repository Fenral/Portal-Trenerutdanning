import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * Programmet og friteksten på en samling (Sivert 19.12.2026). Klokkeslett
 * lagres som dato + tid i Oslo-tid, uten tidssone, slik kurslæreren skriver
 * dem inn.
 */

export type SessionProgramItem = Readonly<{
  id: string;
  sessionId: string;
  /** ISO-dato, «2026-04-24». */
  day: string;
  /** «09:00». */
  startTime: string;
  endTime: string | null;
  title: string;
  note: string | null;
  linkUrl: string | null;
  resourceItemId: string | null;
}>;

export type SessionProgramDay = Readonly<{
  day: string;
  /** «Fredag 24. april». */
  label: string;
  items: readonly SessionProgramItem[];
}>;

type ProgramRow = Readonly<{
  id: string;
  course_session_id: string;
  day: string;
  start_time: string;
  end_time: string | null;
  title: string;
  note: string | null;
  link_url: string | null;
  resource_item_id: string | null;
}>;

const PROGRAM_COLUMNS =
  "id,course_session_id,day,start_time,end_time,title,note,link_url,resource_item_id";

/** «09:00:00» → «09:00». */
export function clockLabel(value: string): string {
  return value.slice(0, 5);
}

function toItem(row: ProgramRow): SessionProgramItem {
  return {
    id: row.id,
    sessionId: row.course_session_id,
    day: row.day,
    startTime: clockLabel(row.start_time),
    endTime: row.end_time ? clockLabel(row.end_time) : null,
    title: row.title,
    note: row.note,
    linkUrl: row.link_url,
    resourceItemId: row.resource_item_id,
  };
}

const DAY_LABEL = new Intl.DateTimeFormat("nb-NO", {
  weekday: "long",
  day: "numeric",
  month: "long",
  timeZone: "UTC",
});

export function programDayLabel(day: string): string {
  const label = DAY_LABEL.format(new Date(`${day}T12:00:00Z`));
  return label.charAt(0).toUpperCase() + label.slice(1);
}

export function groupProgramByDay(
  items: readonly SessionProgramItem[],
): readonly SessionProgramDay[] {
  const sorted = [...items].sort(
    (left, right) =>
      left.day.localeCompare(right.day) ||
      left.startTime.localeCompare(right.startTime),
  );
  const days: { day: string; label: string; items: SessionProgramItem[] }[] =
    [];
  for (const item of sorted) {
    const last = days.at(-1);
    if (last && last.day === item.day) {
      last.items.push(item);
    } else {
      days.push({
        day: item.day,
        label: programDayLabel(item.day),
        items: [item],
      });
    }
  }
  return days;
}

const OSLO_DATE = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Europe/Oslo",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

/** Dagene samlingen varer, i Oslo-tid; valgene i programskjemaet. */
export function sessionDays(startsAt: string, endsAt: string): string[] {
  const first = OSLO_DATE.format(new Date(startsAt));
  const last = OSLO_DATE.format(new Date(endsAt));
  const days: string[] = [];
  const cursor = new Date(`${first}T12:00:00Z`);
  while (days.length < 14) {
    const day = cursor.toISOString().slice(0, 10);
    days.push(day);
    if (day >= last) break;
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }
  return days;
}

function assertNoQueryError(error: { message: string } | null): void {
  if (error) throw new Error(`SESSION_PROGRAM_QUERY_FAILED:${error.message}`);
}

export async function loadSessionProgram(
  client: SupabaseClient,
  sessionId: string,
): Promise<Readonly<{ note: string; items: readonly SessionProgramItem[] }>> {
  const [notes, items] = await Promise.all([
    client
      .from("course_session_notes")
      .select("body")
      .eq("course_session_id", sessionId)
      .maybeSingle(),
    client
      .from("session_program_items")
      .select(PROGRAM_COLUMNS)
      .eq("course_session_id", sessionId)
      .order("day")
      .order("start_time"),
  ]);
  assertNoQueryError(notes.error);
  assertNoQueryError(items.error);

  return {
    note: ((notes.data as { body?: string } | null)?.body ?? "").trim(),
    items: ((items.data ?? []) as ProgramRow[]).map(toItem),
  };
}

/** Antall programpunkter per samling, til merkelappen i oversikten. */
export async function countSessionPrograms(
  client: SupabaseClient,
  sessionIds: readonly string[],
): Promise<ReadonlyMap<string, number>> {
  if (sessionIds.length === 0) return new Map();
  const { data, error } = await client
    .from("session_program_items")
    .select("course_session_id")
    .in("course_session_id", sessionIds as string[]);
  assertNoQueryError(error);

  const counts = new Map<string, number>();
  for (const row of (data ?? []) as { course_session_id: string }[]) {
    counts.set(
      row.course_session_id,
      (counts.get(row.course_session_id) ?? 0) + 1,
    );
  }
  return counts;
}

export type ProgramItemInput = Readonly<{
  day: string;
  start_time: string;
  end_time: string | null;
  title: string;
  note: string | null;
  link_url: string | null;
  resource_item_id: string | null;
}>;

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;
const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isUuid(value: string): boolean {
  return UUID_PATTERN.test(value);
}

/**
 * Skjemaet for et programpunkt. Returnerer null når noe er ugyldig; databasen
 * har de samme kravene, dette gir bare en pen tilbakemelding.
 */
export function parseProgramItemInput(
  fields: Readonly<Record<string, string>>,
  allowedDays: readonly string[],
): ProgramItemInput | null {
  const day = fields.day ?? "";
  const start = fields.startTime ?? "";
  const end = (fields.endTime ?? "").trim();
  const title = (fields.title ?? "").trim();
  const note = (fields.note ?? "").trim();
  let link = (fields.linkUrl ?? "").trim();
  const resource = (fields.resourceItemId ?? "").trim();

  if (!DATE_PATTERN.test(day) || !allowedDays.includes(day)) return null;
  if (!TIME_PATTERN.test(start)) return null;
  if (end && (!TIME_PATTERN.test(end) || end <= start)) return null;
  if (title.length < 1 || title.length > 120) return null;
  if (note.length > 300) return null;
  if (link && !/^https?:\/\//i.test(link)) link = `https://${link}`;
  if (link && !/^https:\/\/\S+$/.test(link)) return null;
  if (resource && !isUuid(resource)) return null;

  return {
    day,
    start_time: start,
    end_time: end || null,
    title,
    note: note || null,
    link_url: link || null,
    resource_item_id: resource || null,
  };
}

export type ProgramLink = Readonly<{
  href: string;
  /** Nettside (Vercel-presentasjon) og PDF åpnes i ny fane. */
  external: boolean;
  label: string;
}>;

export type ProgramItemWithLink = SessionProgramItem &
  Readonly<{ link: ProgramLink | null }>;

type LinkableResource = Readonly<{
  id: string;
  assetId: string;
  mimeType: string;
}>;

/**
 * Lenken på et programpunkt: nettadressen hvis den finnes, ellers fila det
 * peker på. En fil leseren ikke har tilgang til (bare for kurslærere) gir
 * ingen lenke.
 */
export function withProgramLinks(
  items: readonly SessionProgramItem[],
  resources: readonly LinkableResource[],
): ProgramItemWithLink[] {
  const byId = new Map(resources.map((resource) => [resource.id, resource]));
  return items.map((item) => {
    if (item.linkUrl) {
      return {
        ...item,
        link: { href: item.linkUrl, external: true, label: "Åpne" },
      };
    }
    const resource = item.resourceItemId ? byId.get(item.resourceItemId) : null;
    if (!resource) return { ...item, link: null };
    const isPdf = resource.mimeType === "application/pdf";
    return {
      ...item,
      link: isPdf
        ? {
            href: `/resources/${resource.assetId}`,
            external: true,
            label: "Vis",
          }
        : {
            href: `/resources/${resource.assetId}?download=1`,
            external: false,
            label: "Last ned",
          },
    };
  });
}

export function groupProgramWithLinks(
  items: readonly SessionProgramItem[],
  resources: readonly LinkableResource[],
): ReadonlyArray<
  Readonly<{
    day: string;
    label: string;
    items: readonly ProgramItemWithLink[];
  }>
> {
  const linked = new Map(
    withProgramLinks(items, resources).map((item) => [item.id, item]),
  );
  return groupProgramByDay(items).map((day) => ({
    ...day,
    items: day.items.map((item) => linked.get(item.id) as ProgramItemWithLink),
  }));
}
