import type { StudentAttendanceOverview } from "@/features/attendance/student-overview";
import { withCourseScope } from "@/features/courses/my-courses";
import { practiceHref } from "@/features/learning/activity-links";
import { pensumView } from "@/features/learning/pensum";
import type { StudentLearningPathView } from "@/features/learning/student-learning-data";
import type { StudyPlanView } from "@/features/studieplan/requirements";

import type { DashboardStats } from "./student-dashboard";

/**
 * Diplomet på Hjem (valgt av Sivert 29.12.2026): deltakeren fyller ut sitt
 * eget diplom, rute for rute. Hver rad er ett krav, og hver rute er ett steg.
 */
export type DiplomaRow = Readonly<{
  id: "attendance" | "pensum" | "practice" | "exams";
  label: string;
  /** «4 av 6», «40 av 90 t». */
  value: string;
  /** Kravet er oppfylt. Da er alle rutene fylt, også ved ett lovlig fravær. */
  done: boolean;
  /** Hvor mye av hver rute som er fylt, 0–1. 1 gir hake. */
  tiles: readonly number[];
  href: string;
}>;

export type DiplomaProgress = Readonly<{
  rows: readonly DiplomaRow[];
  complete: boolean;
}>;

/** Praksis er timer, ikke steg: omtrent ti timer per rute. */
const HOURS_PER_TILE = 10;
/** Kravet er ikke godkjent ennå, så den siste ruta blir ikke helt full. */
const ALMOST = 0.9;

function clamp(value: number): number {
  return Math.min(1, Math.max(0, value));
}

export function practiceTiles(
  fraction: number,
  requiredHours: number,
  done: boolean,
): readonly number[] {
  const count = Math.min(
    10,
    Math.max(3, Math.round(requiredHours / HOURS_PER_TILE)),
  );
  return Array.from({ length: count }, (_, index) => {
    if (done) return 1;
    const filled = clamp(fraction * count - index);
    return index === count - 1 ? Math.min(ALMOST, filled) : filled;
  });
}

function row(
  input: Omit<DiplomaRow, "tiles"> & { tiles: readonly number[] },
): DiplomaRow {
  return input.done ? { ...input, tiles: input.tiles.map(() => 1) } : input;
}

export function buildDiplomaProgress(
  input: Readonly<{
    learningPath: StudentLearningPathView;
    stats: DashboardStats;
    attendance: Pick<StudentAttendanceOverview, "sessions" | "total"> | null;
    studyPlan: Pick<StudyPlanView, "exams" | "gates"> | null;
    /** Diplomet er utstedt. Da er alt fylt ut. */
    issued: boolean;
  }>,
): DiplomaProgress {
  const { attendance, issued, learningPath, stats, studyPlan } = input;
  const { courseRunId } = learningPath;
  const gateDone = (id: DiplomaRow["id"]) =>
    issued || (studyPlan?.gates.find((gate) => gate.id === id)?.done ?? false);
  const rows: DiplomaRow[] = [];

  if (attendance && attendance.sessions.length > 0) {
    const tiles = attendance.sessions.map(({ cell }) =>
      cell.state === "present" || cell.state === "partial" ? 1 : 0,
    );
    rows.push(
      row({
        id: "attendance",
        label: "Samlinger",
        value: `${tiles.filter(Boolean).length} av ${tiles.length}`,
        done: gateDone("attendance"),
        tiles,
        href: withCourseScope("/student/sessions", courseRunId),
      }),
    );
  }

  const themes = pensumView(learningPath).modules.filter(
    (module) => module.totalCount > 0,
  );
  if (themes.length > 0) {
    const tiles = themes.map((module) =>
      clamp(module.completedCount / module.totalCount),
    );
    rows.push(
      row({
        id: "pensum",
        label: "Pensum",
        value: `${tiles.filter((tile) => tile === 1).length} av ${tiles.length}`,
        done: issued || tiles.every((tile) => tile === 1),
        tiles,
        href: `/student/courses/${courseRunId}`,
      }),
    );
  }

  if (stats.practice) {
    const { fraction, logged, required } = stats.practice;
    const done =
      issued ||
      learningPath.activities.some(
        (activity) =>
          activity.activityType === "practice" &&
          activity.required &&
          activity.completed,
      );
    rows.push(
      row({
        id: "practice",
        label: "Praksis",
        value: `${logged.replace(/ t$/, "")} av ${required}`,
        done,
        tiles: practiceTiles(
          fraction,
          Number.parseFloat(required.replace(",", ".")) || 0,
          done,
        ),
        href: practiceHref(courseRunId),
      }),
    );
  }

  const exams = studyPlan?.gates.some((gate) => gate.id === "exams")
    ? studyPlan.exams
    : [];
  if (exams.length > 0) {
    rows.push(
      row({
        id: "exams",
        label: "Eksamen",
        value: `${exams.filter((exam) => exam.done).length} av ${exams.length}`,
        done: gateDone("exams"),
        tiles: exams.map((exam) => (exam.done ? 1 : 0)),
        href: withCourseScope("/student/assignments", courseRunId),
      }),
    );
  }

  return { rows, complete: issued };
}
