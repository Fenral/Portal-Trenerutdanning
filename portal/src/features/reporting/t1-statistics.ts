import type { SupabaseClient } from "@supabase/supabase-js";

import type { CourseRunView } from "@/features/courses/portfolio";

import { trainerOneStatisticsDefinition } from "./definitions";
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

export async function loadTrainerOneStatistics(
  adminClient: SupabaseClient,
  courses: readonly CourseRunView[],
): Promise<TrainerOneStatistics> {
  const loaded = await Promise.all(
    courses.map(async (course) => {
      const { facts } = await loadCompletionFacts(adminClient, course.id);
      return {
        courseRunId: course.id,
        place: course.locationName ?? course.title,
        year: course.startYear,
        facts,
      };
    }),
  );
  return aggregateTrainerOneStatistics(loaded);
}

/**
 * Hvilke Trener 1-kurs statistikken gjelder. Uten valgte kurs: alle kursene
 * i året. Ukjente id-er og kurs på andre nivåer ignoreres.
 */
export function selectTrainerOneCourses(
  portfolio: readonly CourseRunView[],
  input: Readonly<{ year: number | null; courseIds: readonly string[] }>,
): Readonly<{
  year: number | null;
  years: readonly number[];
  available: readonly CourseRunView[];
  selected: readonly CourseRunView[];
  isAll: boolean;
}> {
  const trainerOne = portfolio.filter((course) => course.templateCode === "T1");
  const years = [...new Set(trainerOne.map((course) => course.startYear))].sort(
    (left, right) => right - left,
  );
  const wanted = new Set(input.courseIds);
  const picked = trainerOne.filter((course) => wanted.has(course.id));
  const year =
    input.year && years.includes(input.year)
      ? input.year
      : (picked[0]?.startYear ?? years[0] ?? null);
  const available = trainerOne
    .filter((course) => course.startYear === year)
    .sort((left, right) =>
      (left.locationName ?? left.title).localeCompare(
        right.locationName ?? right.title,
        "nb-NO",
      ),
    );
  const selectedInYear = available.filter((course) => wanted.has(course.id));
  const selected = selectedInYear.length ? selectedInYear : available;
  return {
    year,
    years,
    available,
    selected,
    isAll: selected.length === available.length,
  };
}

export function trainerOneStatisticsTable(
  statistics: TrainerOneStatistics,
  input: Readonly<{ year: number | null; isAll: boolean; generatedAt: Date }>,
): ReportTable {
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
    ? `alle Trener 1-kurs ${yearLabel}`
    : statistics.courses.map((course) => course.place).join(", ");

  return {
    definition: trainerOneStatisticsDefinition,
    courseTitle: input.isAll
      ? `Trener 1 totalt ${yearLabel}`
      : `Trener 1 ${yearLabel}, ${statistics.courses.length} kurs`,
    generatedAt: input.generatedAt.toISOString(),
    filters: [`Kurs: ${selection}`, "Status: ikke trukket"],
    summary: [
      `Påmeldte totalt: ${statistics.total.enrolled}`,
      `Fullført: ${statistics.total.completed} av ${statistics.total.enrolled}`,
    ],
    columns: [
      "Kurssted",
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

export function parseTrainerOneQuery(
  searchParams: URLSearchParams,
): Readonly<{ year: number | null; courseIds: string[] }> {
  const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
  const rawYear = Number(searchParams.get("ar"));
  return {
    year: Number.isInteger(rawYear) && rawYear > 2000 ? rawYear : null,
    courseIds: searchParams
      .getAll("kurs")
      .filter((value) => uuid.test(value))
      .slice(0, 50),
  };
}

export function trainerOneQueryString(
  input: Readonly<{
    year: number | null;
    courseIds: readonly string[];
    isAll: boolean;
  }>,
): string {
  const params = new URLSearchParams();
  if (input.year) params.set("ar", String(input.year));
  if (!input.isAll) {
    for (const id of input.courseIds) params.append("kurs", id);
  }
  return params.toString();
}
