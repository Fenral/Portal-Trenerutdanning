import type { SupabaseClient } from "@supabase/supabase-js";

import type { CourseRunView } from "@/features/courses/portfolio";
import {
  filterParticipants,
  loadParticipantEntries,
  participantArchiveTable,
} from "@/features/people/participant-overview";

import {
  buildCompletionMatrix,
  completionMatrixTable,
  loadMatrixCourses,
  type MatrixDetail,
} from "./completion-matrix";
import { loadSettledEnrollmentIds } from "./completed";
import { annualSummaryDefinition } from "./definitions";
import { buildReportWorksheetXml } from "./export-excel";
import {
  buildNifWorksheetXml,
  NIF_STYLES,
  NIF_TABLE_STYLE_IDS,
  type NifReportInput,
} from "./nif-report";
import { loadNifReportInput } from "./nif-report-data";
import type { ReportTable } from "./report-builders";
import {
  courseStatisticsLabel,
  levelName,
  loadTrainerOneStatistics,
  statisticsLevels,
  trainerOneStatisticsTable,
  type StatisticsLevel,
  type TrainerOneStatistics,
} from "./t1-statistics";
import { packageWorkbookSheets, type WorkbookSheet } from "./xlsx";

/**
 * Årsrapporten (Sivert, krav 5): alt for ett år i én arbeidsbok, laget fra
 * én side. Administrator velger år, nivåer og hvilke deler som er med.
 */

export const ANNUAL_PARTS = [
  "sammendrag",
  "statistikk",
  "fullforing",
  "deltakere",
  "nif",
] as const;

export type AnnualPart = (typeof ANNUAL_PARTS)[number];

export const ANNUAL_PART_LABEL: Readonly<Record<AnnualPart, string>> = {
  sammendrag: "Sammendrag",
  statistikk: "Statistikk per kurs",
  fullforing: "Fullført og mangler",
  deltakere: "Deltakere med kontaktinfo",
  nif: "Oppmøtelister til NIF",
};

export type AnnualQuery = Readonly<{
  year: number | null;
  levels: readonly StatisticsLevel[];
  parts: readonly AnnualPart[];
  detail: MatrixDetail;
}>;

/** Ingenting valgt betyr alt, så en lenke uten valg gir hele rapporten. */
export function parseAnnualQuery(params: URLSearchParams): AnnualQuery {
  const year = Number(params.get("ar"));
  const wantedLevels = new Set(
    params.getAll("niva").map((value) => value.toUpperCase()),
  );
  const levels = statisticsLevels.filter((level) => wantedLevels.has(level));
  const wantedParts = new Set(params.getAll("innhold"));
  const parts = ANNUAL_PARTS.filter((part) => wantedParts.has(part));
  return {
    year: Number.isInteger(year) && year > 2000 && year < 3000 ? year : null,
    levels: levels.length > 0 ? levels : statisticsLevels,
    parts: parts.length > 0 ? parts : ANNUAL_PARTS,
    detail: params.get("detalj") === "del" ? "del" : "tema",
  };
}

/**
 * Årene det finnes kurs for, nyeste først, og året rapporten gjelder: det
 * valgte, ellers inneværende år, ellers det nyeste året som ikke er fram i tid.
 */
export function annualYears(
  portfolio: readonly CourseRunView[],
  wanted: number | null,
  today: Date,
): Readonly<{ years: readonly number[]; year: number | null }> {
  const years = [...new Set(portfolio.map((course) => course.startYear))].sort(
    (left, right) => right - left,
  );
  const current = Number(
    new Intl.DateTimeFormat("en-CA", {
      timeZone: "Europe/Oslo",
      year: "numeric",
    }).format(today),
  );
  const year =
    wanted !== null && years.includes(wanted)
      ? wanted
      : (years.find((candidate) => candidate <= current) ?? years[0] ?? null);
  return { years, year };
}

export type AnnualLevelStatistics = Readonly<{
  level: StatisticsLevel;
  statistics: TrainerOneStatistics;
}>;

function percentage(part: number, whole: number): number {
  return whole === 0 ? 0 : Math.round((part / whole) * 100);
}

/** Første ark: ett nivå per rad, og en totalrad når flere nivåer er med. */
export function annualSummaryTable(
  levels: readonly AnnualLevelStatistics[],
  year: number,
  generatedAt: Date,
): ReportTable {
  const row = (
    label: string,
    courses: number,
    total: TrainerOneStatistics["total"],
  ): (string | number)[] => [
    label,
    courses,
    total.enrolled,
    total.completed,
    percentage(total.completed, total.enrolled),
    total.averageAttendance,
    total.attendanceMet,
    total.practiceApproved,
    total.withdrawn,
  ];
  const rows = levels.map(({ level, statistics }) =>
    row(levelName(level), statistics.courses.length, statistics.total),
  );
  const sum = (pick: (total: TrainerOneStatistics["total"]) => number) =>
    levels.reduce((value, { statistics }) => value + pick(statistics.total), 0);
  const enrolled = sum((total) => total.enrolled);
  const completed = sum((total) => total.completed);
  if (levels.length > 1) {
    rows.push([
      "Totalt",
      levels.reduce(
        (value, level) => value + level.statistics.courses.length,
        0,
      ),
      enrolled,
      completed,
      percentage(completed, enrolled),
      // Snittet veies med antall påmeldte, så et lite nivå ikke teller likt.
      enrolled === 0
        ? 0
        : Math.round(
            sum((total) => total.averageAttendance * total.enrolled) / enrolled,
          ),
      sum((total) => total.attendanceMet),
      sum((total) => total.practiceApproved),
      sum((total) => total.withdrawn),
    ]);
  }
  return {
    definition: annualSummaryDefinition,
    courseTitle: `Årsrapport ${year}`,
    generatedAt: generatedAt.toISOString(),
    filters: [
      `År: ${year}`,
      `Nivå: ${levels.map(({ level }) => levelName(level)).join(", ")}`,
      "Status: ikke trukket",
    ],
    summary: [
      `Påmeldte totalt: ${enrolled}`,
      `Fullført: ${completed} av ${enrolled}`,
    ],
    columns: [
      "Nivå",
      "Kurs",
      "Påmeldte",
      "Fullført",
      "Fullført (%)",
      "Snitt oppmøte (%)",
      "Oppmøtekrav oppfylt",
      "Praksis godkjent",
      "Trukket",
    ],
    rows,
  };
}

export type AnnualNifSheet = Readonly<{ name: string; input: NifReportInput }>;

/**
 * Setter arkene sammen. Oppmøtelister for kurs uten samlinger kan ikke lages
 * og hoppes over; de står i `skipped` så siden kan si fra.
 */
export function composeAnnualWorkbook(
  input: Readonly<{
    year: number;
    tables: readonly Readonly<{ name: string; table: ReportTable }>[];
    nif: readonly AnnualNifSheet[];
  }>,
): Uint8Array<ArrayBuffer> {
  const sheets: WorkbookSheet[] = input.tables.map(({ name, table }) => ({
    name,
    worksheetXml: buildReportWorksheetXml(table, NIF_TABLE_STYLE_IDS),
  }));
  for (const { name, input: nifInput } of input.nif) {
    sheets.push({ name, worksheetXml: buildNifWorksheetXml(nifInput) });
  }
  return packageWorkbookSheets({
    sheets,
    stylesXml: NIF_STYLES,
    title: `Årsrapport ${input.year}`,
  });
}

export type AnnualReport = Readonly<{
  body: Uint8Array<ArrayBuffer>;
  filename: string;
  sheetCount: number;
}>;

/**
 * Henter alt og bygger arbeidsboka. `client` er den innloggede
 * administratoren (fullføringsgrunnlaget slipper bare inn administrator),
 * `adminClient` leser resten. Gir null når året ikke har kurs.
 */
export async function buildAnnualReport(
  adminClient: SupabaseClient,
  client: SupabaseClient,
  portfolio: readonly CourseRunView[],
  query: AnnualQuery,
  generatedAt: Date,
): Promise<AnnualReport | null> {
  const { year } = annualYears(portfolio, query.year, generatedAt);
  if (year === null) return null;
  const has = (part: AnnualPart) => query.parts.includes(part);
  const byLevel = query.levels
    .map((level) => ({
      level,
      courses: portfolio
        .filter(
          (course) =>
            course.templateCode === level && course.startYear === year,
        )
        .sort((left, right) =>
          courseStatisticsLabel(left, false).localeCompare(
            courseStatisticsLabel(right, false),
            "nb-NO",
          ),
        ),
    }))
    .filter(({ courses }) => courses.length > 0);
  if (byLevel.length === 0) return null;

  const [statistics, matrices, entries, nif, settled] = await Promise.all([
    has("sammendrag") || has("statistikk")
      ? Promise.all(
          byLevel.map(async ({ level, courses }) => ({
            level,
            statistics: await loadTrainerOneStatistics(
              adminClient,
              courses,
              (course) => courseStatisticsLabel(course, false),
            ),
          })),
        )
      : [],
    has("fullforing")
      ? Promise.all(
          byLevel.map(async ({ level, courses }) => ({
            level,
            labels: new Map(
              courses.map((course) => [
                course.id,
                courseStatisticsLabel(course, false),
              ]),
            ),
            courses: await loadMatrixCourses(
              client,
              courses.map((course) => course.id),
            ),
          })),
        )
      : [],
    has("deltakere") ? loadParticipantEntries(adminClient) : [],
    has("nif")
      ? Promise.all(
          byLevel.flatMap(({ level, courses }) =>
            courses.map(async (course) => ({
              name:
                level === "T1"
                  ? `NIF ${course.locationName ?? course.title}`
                  : `NIF ${levelName(level)} ${course.displayYear}`,
              // Mange lister i samme fil: kursnavnet sier også hvilket kurs.
              input: {
                ...(await loadNifReportInput(adminClient, course.id)),
                courseName: course.title,
              },
            })),
          ),
        )
      : [],
    has("fullforing")
      ? loadSettledEnrollmentIds(
          adminClient,
          byLevel.flatMap(({ courses }) => courses.map((course) => course.id)),
        )
      : new Set<string>(),
  ]);

  const tables: { name: string; table: ReportTable }[] = [];
  if (has("sammendrag")) {
    tables.push({
      name: "Sammendrag",
      table: annualSummaryTable(statistics, year, generatedAt),
    });
  }
  if (has("statistikk")) {
    for (const { level, statistics: levelStatistics } of statistics) {
      tables.push({
        name: `Statistikk ${levelName(level)}`,
        table: trainerOneStatisticsTable(levelStatistics, {
          year,
          isAll: true,
          generatedAt,
          level,
        }),
      });
    }
  }
  for (const { level, labels, courses } of matrices) {
    tables.push({
      name: `Fullført og mangler ${level}`,
      table: completionMatrixTable(
        buildCompletionMatrix(courses, labels, {
          detail: query.detail,
          settled,
        }),
        {
          level,
          year,
          place: "",
          picked: [],
          labels,
          onlyMissing: false,
          detail: query.detail,
        },
        generatedAt,
      ),
    });
  }
  if (has("deltakere")) {
    const levels = new Set<string>(byLevel.map(({ level }) => level));
    const filters = {
      level: "" as const,
      area: "",
      club: "",
      status: "" as const,
      year,
      search: "",
      groupBy: "omrade" as const,
    };
    tables.push({
      name: "Deltakere",
      table: participantArchiveTable(
        filterParticipants(entries, filters).filter((entry) =>
          levels.has(entry.level),
        ),
        filters,
        generatedAt,
      ),
    });
  }
  // Uten samlinger finnes det ingen oppmøteliste å lage.
  const nifSheets = nif.filter(({ input }) => input.sessions.length > 0);
  if (tables.length === 0 && nifSheets.length === 0) return null;

  const onlyNif = query.parts.length === 1 && query.parts[0] === "nif";
  const levelSuffix =
    byLevel.length === statisticsLevels.length
      ? ""
      : `-${byLevel.map(({ level }) => level.toLowerCase()).join("-")}`;
  return {
    body: composeAnnualWorkbook({ year, tables, nif: nifSheets }),
    filename: `${onlyNif ? "nif-oppmotelister" : "arsrapport"}-${year}${levelSuffix}.xlsx`,
    sheetCount: tables.length + nifSheets.length,
  };
}
