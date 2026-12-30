import type { SupabaseClient } from "@supabase/supabase-js";

import type { CourseRunView } from "@/features/courses/portfolio";

import { isCompleted, loadSettledEnrollmentIds } from "./completed";
import { statisticsDefinition } from "./definitions";
import {
  loadCompletionFacts,
  type CompletionFact,
  type ReportTable,
} from "./report-builders";

export type TrainerOneCourseStats = Readonly<{
  courseRunId: string;
  place: string;
  year: number;
  enrolled: number;
  withdrawn: number;
  completed: number;
  attendanceMet: number;
  practiceApproved: number;
  averageProgress: number;
  averageAttendance: number;
}>;

export type TrainerOneStatistics = Readonly<{
  courses: readonly TrainerOneCourseStats[];
  total: Omit<TrainerOneCourseStats, "courseRunId" | "place" | "year">;
}>;

type CourseFacts = Readonly<{
  courseRunId: string;
  place: string;
  year: number;
  facts: readonly Pick<
    CompletionFact,
    "status" | "progress" | "attendance" | "practiceApproved" | "complete"
  >[];
}>;

function average(values: readonly number[]): number {
  if (values.length === 0) return 0;
  return Math.round(
    values.reduce((sum, value) => sum + value, 0) / values.length,
  );
}

function summarize(facts: CourseFacts["facts"]) {
  const active = facts.filter((fact) => fact.status !== "withdrawn");
  return {
    enrolled: active.length,
    withdrawn: facts.length - active.length,
    completed: active.filter((fact) => fact.complete).length,
    attendanceMet: active.filter((fact) => fact.attendance.meetsRequirement)
      .length,
    practiceApproved: active.filter((fact) => fact.practiceApproved).length,
    averageProgress: average(active.map((fact) => fact.progress)),
    averageAttendance: average(
      active.map((fact) => fact.attendance.displayPercentage),
    ),
  };
}

/**
 * Ren aggregering: én rad per kurs og én totalrad. Snittene i totalraden
 * regnes over alle påmeldte i utvalget, slik at et lite kurs ikke veier like
 * tungt som et stort.
 */
export function aggregateTrainerOneStatistics(
  courses: readonly CourseFacts[],
): TrainerOneStatistics {
  return {
    courses: courses.map((course) => ({
      courseRunId: course.courseRunId,
      place: course.place,
      year: course.year,
      ...summarize(course.facts),
    })),
    total: summarize(courses.flatMap((course) => course.facts)),
  };
}

export type StatisticsLevel = "T1" | "T2" | "T3";

export const statisticsLevels: readonly StatisticsLevel[] = ["T1", "T2", "T3"];

export function levelName(level: StatisticsLevel): string {
  return `Trener ${level.slice(1)}`;
}

/**
 * Navnet på et kurs i statistikken. Trener 1 har mange kurssteder i samme
 * år, så der er stedet nok. Trener 2 og 3 har ett kurs per år, så der er
 * kursåret navnet; ved flere år på Trener 1 står året foran stedet.
 */
export function courseStatisticsLabel(
  course: CourseRunView,
  multipleYears: boolean,
): string {
  const place = course.locationName ?? course.title;
  if (course.templateCode !== "T1") {
    return course.locationName
      ? `${course.displayYear} · ${course.locationName}`
      : course.displayYear;
  }
  return multipleYears ? `${course.displayYear} · ${place}` : place;
}

export async function loadTrainerOneStatistics(
  adminClient: SupabaseClient,
  courses: readonly CourseRunView[],
  label: (course: CourseRunView) => string = (course) =>
    course.locationName ?? course.title,
): Promise<TrainerOneStatistics> {
  const settled = await loadSettledEnrollmentIds(
    adminClient,
    courses.map((course) => course.id),
  );
  const loaded = await Promise.all(
    courses.map(async (course) => {
      const { facts } = await loadCompletionFacts(adminClient, course.id);
      return {
        courseRunId: course.id,
        place: label(course),
        year: course.startYear,
        facts: facts.map((fact) => ({
          ...fact,
          complete: isCompleted({
            meetsAllRequirements: fact.complete,
            settled: settled.has(fact.enrollmentId),
          }),
        })),
      };
    }),
  );
  return aggregateTrainerOneStatistics(loaded);
}

/**
 * Hvilke kurs statistikken gjelder. Uten valgte kurs: alle kursene i
 * utvalget. Trener 1 velger ett år om gangen (siste år som standard), mens
 * Trener 2 og 3 har ett kurs per år og derfor viser alle år som standard.
 * «Alle år» (`allYears`) kan velges på alle nivåer. Ukjente id-er og kurs på
 * andre nivåer ignoreres.
 */
export function selectTrainerOneCourses(
  portfolio: readonly CourseRunView[],
  input: Readonly<{
    year: number | null;
    courseIds: readonly string[];
    allYears?: boolean;
  }>,
  level: StatisticsLevel = "T1",
): Readonly<{
  level: StatisticsLevel;
  year: number | null;
  years: readonly number[];
  allYears: boolean;
  available: readonly CourseRunView[];
  selected: readonly CourseRunView[];
  isAll: boolean;
}> {
  const atLevel = portfolio.filter((course) => course.templateCode === level);
  const years = [...new Set(atLevel.map((course) => course.startYear))].sort(
    (left, right) => right - left,
  );
  const wanted = new Set(input.courseIds);
  const picked = atLevel.filter((course) => wanted.has(course.id));
  const allYears =
    input.allYears === true ||
    (level !== "T1" && !(input.year && years.includes(input.year)));
  const year = allYears
    ? null
    : input.year && years.includes(input.year)
      ? input.year
      : (picked[0]?.startYear ?? years[0] ?? null);
  const name = (course: CourseRunView) => course.locationName ?? course.title;
  const available = atLevel
    .filter((course) => allYears || course.startYear === year)
    .sort(
      (left, right) =>
        right.startYear - left.startYear ||
        name(left).localeCompare(name(right), "nb-NO"),
    );
  const selectedInScope = available.filter((course) => wanted.has(course.id));
  const selected = selectedInScope.length ? selectedInScope : available;
  return {
    level,
    year,
    years,
    allYears,
    available,
    selected,
    isAll: selected.length === available.length,
  };
}

export function trainerOneStatisticsTable(
  statistics: TrainerOneStatistics,
  input: Readonly<{
    year: number | null;
    isAll: boolean;
    generatedAt: Date;
    level?: StatisticsLevel;
  }>,
): ReportTable {
  const name = levelName(input.level ?? "T1");
  const row = (
    label: string,
    stats: TrainerOneStatistics["total"],
  ): (string | number)[] => [
    label,
    stats.enrolled,
    stats.completed,
    stats.averageProgress,
    stats.averageAttendance,
    stats.attendanceMet,
    stats.practiceApproved,
    stats.withdrawn,
  ];
  const yearLabel = input.year ? String(input.year) : "alle år";
  const selection = input.isAll
    ? `alle ${name}-kurs ${yearLabel}`
    : statistics.courses.map((course) => course.place).join(", ");

  return {
    definition: statisticsDefinition(input.level ?? "T1"),
    courseTitle: input.isAll
      ? `${name} totalt ${yearLabel}`
      : `${name} ${yearLabel}, ${statistics.courses.length} kurs`,
    generatedAt: input.generatedAt.toISOString(),
    filters: [`Kurs: ${selection}`, "Status: ikke trukket"],
    summary: [
      `Påmeldte totalt: ${statistics.total.enrolled}`,
      `Fullført: ${statistics.total.completed} av ${statistics.total.enrolled}`,
    ],
    columns: [
      input.level && input.level !== "T1" ? "Kurs" : "Kurssted",
      "Påmeldte",
      "Fullført",
      "Snitt progresjon (%)",
      "Snitt oppmøte (%)",
      "Oppmøtekrav oppfylt",
      "Praksis godkjent",
      "Trukket",
    ],
    rows: [
      ...statistics.courses.map((course) => row(course.place, course)),
      row("Totalt", statistics.total),
    ],
  };
}

export function parseTrainerOneQuery(searchParams: URLSearchParams): Readonly<{
  year: number | null;
  courseIds: string[];
  allYears: boolean;
  level: StatisticsLevel;
}> {
  const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
  const rawYear = searchParams.get("ar");
  const year = Number(rawYear);
  const rawLevel = searchParams.get("niva")?.toUpperCase();
  return {
    year: Number.isInteger(year) && year > 2000 ? year : null,
    courseIds: searchParams
      .getAll("kurs")
      .filter((value) => uuid.test(value))
      .slice(0, 50),
    allYears: rawYear === "alle",
    level: statisticsLevels.find((level) => level === rawLevel) ?? "T1",
  };
}

export function trainerOneQueryString(
  input: Readonly<{
    year: number | null;
    courseIds: readonly string[];
    isAll: boolean;
    allYears?: boolean;
    level?: StatisticsLevel;
  }>,
): string {
  const params = new URLSearchParams();
  if (input.level && input.level !== "T1") params.set("niva", input.level);
  if (input.allYears) params.set("ar", "alle");
  else if (input.year) params.set("ar", String(input.year));
  if (!input.isAll) {
    for (const id of input.courseIds) params.append("kurs", id);
  }
  return params.toString();
}
