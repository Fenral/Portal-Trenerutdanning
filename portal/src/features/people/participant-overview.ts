import { isCompleted } from "@/features/reporting/completed";
import type { SupabaseClient } from "@supabase/supabase-js";

import { loadCoursePortfolio } from "@/features/courses/portfolio";
import {
  areaForClub,
  COUNTIES,
  REGIONS,
  regionForCounty,
  UNKNOWN_AREA,
  type County,
  type Region,
} from "@/features/locations/club-regions";
import { participantArchiveDefinition } from "@/features/reporting/definitions";
import {
  loadCompletionFacts,
  type ReportTable,
} from "@/features/reporting/report-builders";

/**
 * Deltakeroversikten for admin: én rad per påmelding, med nivå, år, klubb,
 * område og om påmeldingen er fullført. Filtrene kan kombineres fritt, slik
 * at man for eksempel ser hvor mange fra én klubb som fullførte Trener 2 i et
 * bestemt år.
 */

export type Level = "T1" | "T2" | "T3";
export type ParticipantState = "completed" | "not_completed" | "withdrawn";

export type ParticipantEntry = Readonly<{
  enrollmentId: string;
  profileId: string;
  name: string;
  /** Null når kontaktinfoen er slettet på forespørsel. */
  email: string | null;
  phone: string | null;
  club: string;
  county: County | null;
  region: Region | null;
  level: Level;
  year: number;
  courseRunId: string;
  courseLabel: string;
  state: ParticipantState;
  progress: number;
  /** Datoen på diplomet. */
  completedOn: string | null;
}>;

export const NO_CLUB = "Uten klubb";

/** Adressen databasen setter når kontaktinfo eller hele personen slettes. */
export const DELETED_EMAIL_DOMAIN = "@anonymisert.invalid";

export type StatusFilter = "" | "fullfort" | "ikke-fullfort" | "trukket";
export type GroupBy = "omrade" | "fylke" | "klubb" | "niva" | "ar";

export type ParticipantFilters = Readonly<{
  level: Level | "";
  /** Landsdel, fylke eller «Ukjent område». */
  area: string;
  club: string;
  status: StatusFilter;
  year: number | null;
  /** Fritt søk i navn, e-post og telefon. */
  search: string;
  groupBy: GroupBy;
}>;

const LEVELS: readonly Level[] = ["T1", "T2", "T3"];
const STATUSES: readonly StatusFilter[] = [
  "fullfort",
  "ikke-fullfort",
  "trukket",
];
const GROUPINGS: readonly GroupBy[] = [
  "omrade",
  "fylke",
  "klubb",
  "niva",
  "ar",
];

export const LEVEL_LABEL: Readonly<Record<Level, string>> = {
  T1: "Trener 1",
  T2: "Trener 2",
  T3: "Trener 3",
};

export const STATE_LABEL: Readonly<Record<ParticipantState, string>> = {
  completed: "Fullført",
  not_completed: "Ikke fullført",
  withdrawn: "Sluttet",
};

export const STATUS_LABEL: Readonly<Record<StatusFilter, string>> = {
  "": "Alle unntatt sluttet",
  fullfort: "Fullført",
  "ikke-fullfort": "Ikke fullført",
  trukket: "Sluttet",
};

export const GROUP_LABEL: Readonly<Record<GroupBy, string>> = {
  omrade: "Landsdel",
  fylke: "Fylke",
  klubb: "Klubb",
  niva: "Nivå",
  ar: "År",
};

type SearchInput = Readonly<{ get(name: string): string | null }>;

export function parseParticipantFilters(
  params: SearchInput,
): ParticipantFilters {
  const level = params.get("niva") ?? "";
  const status = params.get("status") ?? "";
  const groupBy = params.get("fordel") ?? "";
  const year = Number.parseInt(params.get("ar") ?? "", 10);
  return {
    level: (LEVELS as readonly string[]).includes(level)
      ? (level as Level)
      : "",
    area: (params.get("omrade") ?? "").slice(0, 60),
    club: (params.get("klubb") ?? "").slice(0, 80),
    status: (STATUSES as readonly string[]).includes(status)
      ? (status as StatusFilter)
      : "",
    year: Number.isInteger(year) && year > 1900 && year < 3000 ? year : null,
    search: (params.get("sok") ?? "").trim().slice(0, 80),
    groupBy: (GROUPINGS as readonly string[]).includes(groupBy)
      ? (groupBy as GroupBy)
      : "omrade",
  };
}

export function participantFilterQuery(
  filters: ParticipantFilters,
  override: Partial<ParticipantFilters> = {},
): string {
  const merged = { ...filters, ...override };
  const search = new URLSearchParams();
  if (merged.search) search.set("sok", merged.search);
  if (merged.level) search.set("niva", merged.level);
  if (merged.area) search.set("omrade", merged.area);
  if (merged.club) search.set("klubb", merged.club);
  if (merged.status) search.set("status", merged.status);
  if (merged.year) search.set("ar", String(merged.year));
  if (merged.groupBy !== "omrade") search.set("fordel", merged.groupBy);
  return search.toString();
}

function matchesArea(entry: ParticipantEntry, area: string): boolean {
  if (!area) return true;
  if (area === UNKNOWN_AREA) return entry.county === null;
  return entry.region === area || entry.county === area;
}

function matchesStatus(entry: ParticipantEntry, status: StatusFilter): boolean {
  switch (status) {
    case "fullfort":
      return entry.state === "completed";
    case "ikke-fullfort":
      return entry.state === "not_completed";
    case "trukket":
      return entry.state === "withdrawn";
    default:
      // Uten statusvalg telles ikke trukne deltakere med.
      return entry.state !== "withdrawn";
  }
}

function matchesSearch(entry: ParticipantEntry, search: string): boolean {
  if (!search) return true;
  const needle = search.toLocaleLowerCase("nb-NO");
  const digits = search.replace(/\D/g, "");
  return (
    entry.name.toLocaleLowerCase("nb-NO").includes(needle) ||
    (entry.email?.includes(needle) ?? false) ||
    (digits.length >= 4 &&
      (entry.phone?.replace(/\D/g, "").includes(digits) ?? false))
  );
}

export function filterParticipants(
  entries: readonly ParticipantEntry[],
  filters: ParticipantFilters,
): ParticipantEntry[] {
  return entries.filter(
    (entry) =>
      matchesSearch(entry, filters.search) &&
      (!filters.level || entry.level === filters.level) &&
      matchesArea(entry, filters.area) &&
      (!filters.club || (entry.club || NO_CLUB) === filters.club) &&
      (!filters.year || entry.year === filters.year) &&
      matchesStatus(entry, filters.status),
  );
}

export type ParticipantSummary = Readonly<{
  total: number;
  completed: number;
  notCompleted: number;
  withdrawn: number;
  /** Fullført av alle som ikke har sluttet, i hele prosent. */
  completionRate: number | null;
  people: number;
}>;

export function summarizeParticipants(
  entries: readonly ParticipantEntry[],
): ParticipantSummary {
  let completed = 0;
  let notCompleted = 0;
  let withdrawn = 0;
  for (const entry of entries) {
    if (entry.state === "completed") completed += 1;
    else if (entry.state === "withdrawn") withdrawn += 1;
    else notCompleted += 1;
  }
  const counted = completed + notCompleted;
  return {
    total: entries.length,
    completed,
    notCompleted,
    withdrawn,
    completionRate: counted ? Math.round((completed / counted) * 100) : null,
    people: new Set(entries.map((entry) => entry.profileId)).size,
  };
}

function groupKey(entry: ParticipantEntry, groupBy: GroupBy): string {
  switch (groupBy) {
    case "omrade":
      return entry.region ?? UNKNOWN_AREA;
    case "fylke":
      return entry.county ?? UNKNOWN_AREA;
    case "klubb":
      return entry.club || NO_CLUB;
    case "niva":
      return LEVEL_LABEL[entry.level];
    case "ar":
      return String(entry.year);
  }
}

function groupOrder(groupBy: GroupBy): readonly string[] {
  switch (groupBy) {
    case "omrade":
      return REGIONS;
    case "fylke":
      return COUNTIES;
    case "niva":
      return LEVELS.map((level) => LEVEL_LABEL[level]);
    default:
      return [];
  }
}

export type ParticipantGroup = Readonly<{ key: string } & ParticipantSummary>;

/** Tall per gruppe, i fast rekkefølge for landsdel, fylke og nivå. */
export function groupParticipants(
  entries: readonly ParticipantEntry[],
  groupBy: GroupBy,
): ParticipantGroup[] {
  const buckets = new Map<string, ParticipantEntry[]>();
  for (const entry of entries) {
    const key = groupKey(entry, groupBy);
    const bucket = buckets.get(key);
    if (bucket) bucket.push(entry);
    else buckets.set(key, [entry]);
  }
  const order = groupOrder(groupBy);
  const rank = (key: string) => {
    const index = order.indexOf(key);
    if (index >= 0) return index;
    return key === UNKNOWN_AREA || key === NO_CLUB
      ? Number.MAX_SAFE_INTEGER
      : order.length;
  };
  return [...buckets.entries()]
    .map(([key, bucket]) => ({ key, ...summarizeParticipants(bucket) }))
    .sort((left, right) => {
      const byRank = rank(left.key) - rank(right.key);
      if (byRank !== 0) return byRank;
      if (groupBy === "ar") return Number(right.key) - Number(left.key);
      return left.key.localeCompare(right.key, "nb-NO");
    });
}

export type FilterOptions = Readonly<{
  years: readonly number[];
  clubs: readonly string[];
  /** Landsdeler og fylker som har deltakere, og om noen mangler område. */
  regions: readonly Readonly<{ region: Region; counties: readonly County[] }>[];
  hasUnknownArea: boolean;
}>;

export function participantFilterOptions(
  entries: readonly ParticipantEntry[],
): FilterOptions {
  const counties = new Set(
    entries.flatMap((entry) => (entry.county ? [entry.county] : [])),
  );
  return {
    years: [...new Set(entries.map((entry) => entry.year))].sort(
      (left, right) => right - left,
    ),
    clubs: [...new Set(entries.map((entry) => entry.club || NO_CLUB))].sort(
      (left, right) => left.localeCompare(right, "nb-NO"),
    ),
    regions: REGIONS.map((region) => ({
      region,
      counties: COUNTIES.filter(
        (county) => counties.has(county) && regionForCounty(county) === region,
      ),
    })).filter((group) => group.counties.length > 0),
    hasUnknownArea: entries.some((entry) => entry.county === null),
  };
}

/** Arkivet som Excel: hvem som har fullført hva, med kontaktinfo. */
export function participantArchiveTable(
  entries: readonly ParticipantEntry[],
  filters: ParticipantFilters,
  generatedAt: Date,
): ReportTable {
  const chosen = [
    filters.level ? LEVEL_LABEL[filters.level] : null,
    filters.year ? String(filters.year) : null,
    filters.area || null,
    filters.club || null,
    filters.status ? STATUS_LABEL[filters.status] : null,
    filters.search ? `«${filters.search}»` : null,
  ].filter((value) => value !== null);
  return {
    definition: participantArchiveDefinition,
    courseTitle: chosen.join(", ") || "Alle kurs og år",
    generatedAt: generatedAt.toISOString(),
    filters: chosen,
    summary: [`Antall påmeldinger: ${entries.length}`],
    columns: [
      "Navn",
      "E-post",
      "Telefon",
      "Klubb",
      "Område",
      "Nivå",
      "Kurs",
      "År",
      "Status",
      "Fullført dato",
    ],
    rows: entries.map((entry) => [
      entry.name,
      entry.email ?? "",
      entry.phone ?? "",
      entry.club,
      entry.county ?? UNKNOWN_AREA,
      LEVEL_LABEL[entry.level],
      entry.courseLabel,
      entry.year,
      STATE_LABEL[entry.state],
      entry.completedOn ?? "",
    ]),
  };
}

/** Alle påmeldinger på alle kurs, med samme fullføringsregel som rapportene. */
export async function loadParticipantEntries(
  adminClient: SupabaseClient,
): Promise<ParticipantEntry[]> {
  const courses = await loadCoursePortfolio(adminClient, {
    includeCancelled: true,
  });
  const perCourse = await Promise.all(
    courses.map(async (course) => {
      const [{ base, facts }, certificates] = await Promise.all([
        loadCompletionFacts(adminClient, course.id),
        adminClient
          .from("certificates")
          .select("enrollment_id,completed_on")
          .eq("course_run_id", course.id),
      ]);
      if (certificates.error) throw new Error("PARTICIPANT_ARCHIVE_FAILED");
      const completedOn = new Map(
        certificates.data.map((row) => [
          row.enrollment_id as string,
          row.completed_on as string,
        ]),
      );
      return facts.map((fact): ParticipantEntry => {
        const profile = base.profileById.get(fact.profileId);
        const area = areaForClub(profile?.club_name);
        return {
          enrollmentId: fact.enrollmentId,
          profileId: fact.profileId,
          name: profile?.display_name ?? "Ukjent deltaker",
          email:
            profile && !profile.normalized_email.endsWith(DELETED_EMAIL_DOMAIN)
              ? profile.normalized_email
              : null,
          phone: profile?.phone ?? null,
          club: area.club,
          county: area.county,
          region: area.region,
          level: course.templateCode,
          year: course.startYear,
          courseRunId: course.id,
          courseLabel: course.locationName ?? course.title,
          state:
            fact.status === "withdrawn"
              ? "withdrawn"
              : isCompleted({
                    meetsAllRequirements: fact.complete,
                    // Diplomet står, også om kravene på kurset endres senere.
                    settled:
                      fact.status === "completed" ||
                      completedOn.has(fact.enrollmentId),
                  })
                ? "completed"
                : "not_completed",
          progress: fact.progress,
          completedOn: completedOn.get(fact.enrollmentId) ?? null,
        };
      });
    }),
  );
  return perCourse
    .flat()
    .sort((left, right) => left.name.localeCompare(right.name, "nb-NO"));
}
