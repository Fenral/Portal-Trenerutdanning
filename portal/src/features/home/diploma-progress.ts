import type { StudentAttendanceOverview } from "@/features/attendance/student-overview";
import { withCourseScope } from "@/features/courses/my-courses";
import { pensumHref, practiceHref } from "@/features/learning/activity-links";
import { pensumView } from "@/features/learning/pensum";
import type { StudentLearningPathView } from "@/features/learning/student-learning-data";
import {
  examAnswer,
  issuedAnswer,
  minutesFromLabel,
  pensumAnswer,
  practiceAnswer,
  type AnswerKey,
} from "@/features/studieplan/answers";
import type { StudyPlanView } from "@/features/studieplan/requirements";

import type { DashboardStats } from "./student-dashboard";

/**
 * Læringsløpet på Hjem (Sivert 29.12.2026): deltakeren fyller det ut rute for
 * rute fram til diplomet. Hver rad er ett krav, og hver rute er ett steg.
 * Praksis er timer og har én stolpe.
 */
export type DiplomaRow = Readonly<{
  id: "attendance" | "pensum" | "practice" | "exams";
  label: string;
  /** «4 av 6», «40 av 90 t». Skrevet som på Læringsløp. */
  value: string;
  /** Står foran verdien: «44 % · ». */
  prefix?: string;
  /** Svaret raden viser, for prøven «samme svar». Null for samlinger i antall. */
  answerKey: AnswerKey | null;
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

/** Timene er ført, men praksisen er ikke godkjent: stolpen blir ikke helt full. */
const ALMOST = 0.99;

function clamp(value: number): number {
  return Math.min(1, Math.max(0, value));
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
        answerKey: null,
        done: gateDone("attendance"),
        tiles,
        href: withCourseScope("/student/sessions", courseRunId),
      }),
    );
  }

  // Samme telling som på Læringsløp og Pensum: én rute per modul.
  const pensum = pensumView(learningPath)
    .modules.flatMap((module) => module.activities)
    .filter((activity) => activity.required);
  if (pensum.length > 0) {
    const tiles = pensum.map((activity) => (activity.completed ? 1 : 0));
    rows.push(
      row({
        id: "pensum",
        label: "Pensum",
        value: issuedAnswer(
          pensumAnswer(tiles.filter(Boolean).length, tiles.length),
          issued,
        ).text,
        answerKey: "pensum",
        done: issued || tiles.every((tile) => tile === 1),
        tiles,
        href: pensumHref(courseRunId),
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
        prefix: done ? undefined : `${Math.round(clamp(fraction) * 100)} % · `,
        value: practiceAnswer(
          minutesFromLabel(logged),
          minutesFromLabel(required),
          done,
        ).text,
        answerKey: "praksis",
        done,
        tiles: [Math.min(ALMOST, clamp(fraction))],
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
        value: issuedAnswer(
          examAnswer(exams.filter((exam) => exam.done).length, exams.length),
          issued,
        ).text,
        answerKey: "eksamen",
        done: gateDone("exams"),
        tiles: exams.map((exam) => (exam.done ? 1 : 0)),
        href: withCourseScope("/student/assignments", courseRunId),
      }),
    );
  }

  return { rows, complete: issued };
}
