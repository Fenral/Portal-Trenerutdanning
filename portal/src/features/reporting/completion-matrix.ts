import type { SupabaseClient } from "@supabase/supabase-js";

import type { CourseRunView } from "@/features/courses/portfolio";
import { ATTENDANCE_REQUIREMENT_RATIO } from "@/features/attendance/percentage";
import { isPensumType } from "@/features/learning/pensum";

import { completionMatrixDefinition } from "./definitions";
import type { ReportTable } from "./report-builders";
import {
  courseStatisticsLabel,
  levelName,
  parseTrainerOneQuery,
  selectTrainerOneCourses,
  type StatisticsLevel,
} from "./t1-statistics";

/**
 * Fullføringsrapporten (Sivert 29.12.2026): én rad per deltaker og én kolonne
 * per krav, ned på pensumtema, med fullført eller mangler.
 */

export type MatrixActivity = Readonly<{
  id: string;
  title: string;
  type: string;
  moduleTitle: string;
}>;

export type MatrixParticipant = Readonly<{
  enrollmentId: string;
  name: string;
  email: string;
  club: string | null;
  complete: boolean;
  attendanceMet: boolean;
  attendancePercentage: number;
  completed: readonly string[];
}>;

export type MatrixCourse = Readonly<{
  courseRunId: string;
  activities: readonly MatrixActivity[];
  participants: readonly MatrixParticipant[];
}>;

export type MatrixColumn = Readonly<{ key: string; label: string }>;

export type MatrixCell = Readonly<{
  done: boolean;
  /** «3 av 8» når noe av temaet er gjort. */
  progress: string | null;
}>;

export type MatrixRow = Readonly<{
  enrollmentId: string;
  courseRunId: string;
  courseLabel: string;
  name: string;
  email: string;
  club: string | null;
  complete: boolean;
  attendancePercentage: number;
  /** Null når kravet ikke finnes på kurset til deltakeren. */
  cells: ReadonlyMap<string, MatrixCell>;
  /** Kravene som mangler, i kolonnerekkefølge. */
  missing: readonly string[];
}>;

export type CompletionMatrix = Readonly<{
  columns: readonly MatrixColumn[];
  rows: readonly MatrixRow[];
}>;

/** Radene fra databasen. Funksjonen slipper bare inn administrator. */
export async function loadMatrixCourses(
  client: SupabaseClient,
  courseRunIds: readonly string[],
): Promise<readonly MatrixCourse[]> {
  if (courseRunIds.length === 0) return [];
  const { data, error } = await client.rpc("get_completion_matrix", {
    target_course_run_ids: courseRunIds,
  });
  if (error) throw new Error(`COMPLETION_MATRIX_FAILED:${error.message}`);
  return (data ?? []) as MatrixCourse[];
}

/**
 * Hvor fint pensum deles: ett krav per tema, eller ett per del i temaet
 * (Sivert 30.12.2026: «mangler» skal kunne gå ned til enkelt pensumstoff).
 */
export type MatrixDetail = "tema" | "del";

type Requirement = MatrixColumn & Readonly<{ activityIds: readonly string[] }>;

const ATTENDANCE: Requirement = {
  key: "attendance",
  label: "Oppmøte",
  activityIds: [],
};

/**
 * Kravene på ett kurs. Kursene er kopier av hverandre uten felles id-er, så
 * samme tema på to kurs kjennes igjen på tittelen.
 */
function requirementsOf(
  course: MatrixCourse,
  detail: MatrixDetail,
): Requirement[] {
  const pensum = new Map<string, Requirement>();
  const practice: string[] = [];
  const exams: Requirement[] = [];
  for (const activity of course.activities) {
    if (isPensumType(activity.type)) {
      const theme = activity.moduleTitle.trim();
      const part = activity.title.replace(/^Kontrollspørsmål:\s*/i, "").trim();
      // En del som heter det samme som temaet, står bare med ett navn.
      const split =
        detail === "del" &&
        part.toLocaleLowerCase("nb-NO") !== theme.toLocaleLowerCase("nb-NO");
      const label = split ? `${theme}: ${part}` : theme;
      const key = `pensum:${label.toLocaleLowerCase("nb-NO")}`;
      pensum.set(key, {
        key,
        label,
        activityIds: [...(pensum.get(key)?.activityIds ?? []), activity.id],
      });
    } else if (activity.type === "practice") {
      practice.push(activity.id);
    } else {
      const label = activity.title.trim();
      exams.push({
        key: `exam:${label.toLocaleLowerCase("nb-NO")}`,
        label,
        activityIds: [activity.id],
      });
    }
  }
  return [
    ATTENDANCE,
    ...pensum.values(),
    ...(practice.length > 0
      ? [{ key: "practice", label: "Praksis", activityIds: practice }]
      : []),
    ...exams,
  ];
}

const GROUP_ORDER = ["attendance", "pensum", "practice", "exam"];

function groupOf(column: MatrixColumn): number {
  return GROUP_ORDER.indexOf(column.key.split(":")[0]);
}

/** Hvem som skal ha påminnelse, og om hva. */
export function reminderItems(
  matrix: CompletionMatrix,
): readonly Readonly<{ enrollmentId: string; missing: string }>[] {
  return matrix.rows
    .filter((row) => row.missing.length > 0)
    .map((row) => ({
      enrollmentId: row.enrollmentId,
      missing: row.missing.join(", "),
    }));
}

/** Nok oppmøte, men en samling er ikke ført ennå, gir ikke fullført. */
export function attendanceNote(percentage: number): string {
  return percentage >= ATTENDANCE_REQUIREMENT_RATIO * 100
    ? `${percentage} %, ikke ferdig ført`
    : `${percentage} %`;
}

export function buildCompletionMatrix(
  courses: readonly MatrixCourse[],
  labels: ReadonlyMap<string, string>,
  options: Readonly<{
    onlyMissing?: boolean;
    detail?: MatrixDetail;
    /** Påmeldinger med diplom: de har fullført, og mangler ingenting. */
    settled?: ReadonlySet<string>;
  }> = {},
): CompletionMatrix {
  const columns = new Map<string, MatrixColumn>();
  const rows: MatrixRow[] = [];

  for (const course of courses) {
    const requirements = requirementsOf(course, options.detail ?? "tema");
    for (const { key, label } of requirements) {
      if (!columns.has(key)) columns.set(key, { key, label });
    }
    for (const participant of course.participants) {
      const completed = new Set(participant.completed);
      const cells = new Map<string, MatrixCell>();
      for (const requirement of requirements) {
        if (requirement === ATTENDANCE) {
          cells.set(requirement.key, {
            done: participant.attendanceMet,
            progress: participant.attendanceMet
              ? null
              : attendanceNote(participant.attendancePercentage),
          });
          continue;
        }
        const total = requirement.activityIds.length;
        const count = requirement.activityIds.filter((id) =>
          completed.has(id),
        ).length;
        cells.set(requirement.key, {
          done: count === total,
          progress: count > 0 && count < total ? `${count} av ${total}` : null,
        });
      }
      // Diplomet står, også om kurset har fått nye krav etterpå.
      const settled = options.settled?.has(participant.enrollmentId) ?? false;
      const missing = settled
        ? []
        : requirements
            .filter((requirement) => !cells.get(requirement.key)?.done)
            .map((requirement) => requirement.label);
      rows.push({
        enrollmentId: participant.enrollmentId,
        courseRunId: course.courseRunId,
        courseLabel: labels.get(course.courseRunId) ?? "",
        name: participant.name,
        email: participant.email,
        club: participant.club,
        // Et kurs uten læringsløp har ingen krav å mangle, men er ikke ferdig.
        complete: settled || (participant.complete && missing.length === 0),
        attendancePercentage: participant.attendancePercentage,
        cells,
        missing,
      });
    }
  }

  return {
    columns: [...columns.values()].sort(
      (left, right) => groupOf(left) - groupOf(right),
    ),
    rows: rows
      .filter((row) => !options.onlyMissing || !row.complete)
      .sort(
        (left, right) =>
          left.name.localeCompare(right.name, "nb-NO") ||
          left.courseLabel.localeCompare(right.courseLabel, "nb-NO"),
      ),
  };
}

export type CompletionQuery = ReturnType<typeof parseTrainerOneQuery> &
  Readonly<{ place: string; onlyMissing: boolean; detail: MatrixDetail }>;

export function parseCompletionQuery(params: URLSearchParams): CompletionQuery {
  return {
    ...parseTrainerOneQuery(params),
    place: (params.get("sted") ?? "").slice(0, 200),
    onlyMissing: params.get("mangler") === "1",
    detail: params.get("detalj") === "del" ? "del" : "tema",
  };
}

/** Kursene rapporten gjelder, og valgene filtrene kan by på. */
export function selectCompletionCourses(
  portfolio: readonly CourseRunView[],
  query: CompletionQuery,
) {
  const scope = selectTrainerOneCourses(portfolio, query, query.level);
  const places = [
    ...new Set(
      scope.available.flatMap((course) => course.locationName?.trim() || []),
    ),
  ].sort((left, right) => left.localeCompare(right, "nb-NO"));
  const place = places.includes(query.place) ? query.place : "";
  const courses = scope.available.filter(
    (course) => !place || course.locationName?.trim() === place,
  );
  const wanted = new Set(query.courseIds);
  const picked = courses.filter((course) => wanted.has(course.id));
  const selected = picked.length > 0 ? picked : courses;
  const multipleYears =
    new Set(scope.available.map((course) => course.startYear)).size > 1;
  return {
    level: scope.level,
    year: scope.year,
    years: scope.years,
    allYears: scope.allYears,
    places,
    place,
    courses,
    picked,
    selected,
    onlyMissing: query.onlyMissing,
    detail: query.detail,
    labels: new Map(
      scope.available.map((course) => [
        course.id,
        courseStatisticsLabel(course, multipleYears),
      ]),
    ) as ReadonlyMap<string, string>,
  };
}

export type CompletionSelection = ReturnType<typeof selectCompletionCourses>;

export function completionQueryString(selection: CompletionSelection): string {
  const params = new URLSearchParams({ niva: selection.level });
  params.set("ar", selection.year ? String(selection.year) : "alle");
  if (selection.place) params.set("sted", selection.place);
  for (const course of selection.picked) params.append("kurs", course.id);
  if (selection.onlyMissing) params.set("mangler", "1");
  if (selection.detail === "del") params.set("detalj", "del");
  return params.toString();
}

/** Samme tabell til Excel: «Fullført» eller «Mangler», så kolonnene kan filtreres. */
export function completionMatrixTable(
  matrix: CompletionMatrix,
  selection: Pick<
    CompletionSelection,
    "year" | "place" | "picked" | "labels" | "onlyMissing"
  > & { level: StatisticsLevel; detail?: MatrixDetail },
  generatedAt: Date,
): ReportTable {
  const year = selection.year ? String(selection.year) : "alle år";
  return {
    definition: completionMatrixDefinition,
    courseTitle: `${levelName(selection.level)} ${year}`,
    generatedAt: generatedAt.toISOString(),
    filters: [
      `Nivå: ${levelName(selection.level)}`,
      `År: ${year}`,
      `Sted: ${selection.place || "alle"}`,
      `Kurs: ${
        selection.picked
          .map((course) => selection.labels.get(course.id) ?? course.title)
          .join(", ") || "alle"
      }`,
      ...(selection.onlyMissing ? ["Bare deltakere som mangler noe"] : []),
      ...(selection.detail === "del" ? ["Pensum: hver del for seg"] : []),
    ],
    summary: [
      `Fullført: ${matrix.rows.filter((row) => row.complete).length} av ${matrix.rows.length}`,
    ],
    columns: [
      "Navn",
      "E-post",
      "Klubb",
      "Kurs",
      ...matrix.columns.map((column) => column.label),
      "Oppmøte (%)",
      "Fullført",
      "Mangler",
    ],
    rows: matrix.rows.map((row) => [
      row.name,
      row.email,
      row.club ?? "",
      row.courseLabel,
      ...matrix.columns.map((column) => {
        const cell = row.cells.get(column.key);
        return cell ? (cell.done ? "Fullført" : "Mangler") : "";
      }),
      row.attendancePercentage,
      row.complete ? "Ja" : "Nei",
      row.missing.join(", "),
    ]),
  };
}
