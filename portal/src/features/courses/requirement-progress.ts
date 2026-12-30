import type { SupabaseClient } from "@supabase/supabase-js";

import { matrixCell } from "@/features/attendance/matrix";
import { isPensumType } from "@/features/learning/pensum";
import { formatHours } from "@/features/practice/plan-model";
import {
  ANSWER_DONE,
  attendanceAnswer,
  examAnswer,
  pensumAnswer,
  practiceAnswer,
} from "@/features/studieplan/answers";
import type {
  MatrixCourse,
  MatrixParticipant,
} from "@/features/reporting/completion-matrix";

/**
 * Progresjonen per krav på kurssiden (Sivert 29.12.2026): én rad per deltaker
 * og én kolonne per krav, med de samme fire kravene og de samme rutene som
 * deltakeren selv ser på Hjem.
 */
export type RequirementId = "attendance" | "pensum" | "practice" | "exams";

export type RequirementPart = Readonly<{
  title: string;
  /** Det som står i boksen når man peker: «Til stede», «1 av 2». */
  note: string;
  /** Hvor mye av ruten som er fylt, 0–1. 1 er gjort. */
  fill: number;
  /** Fravær som er ført. Skilles fra det som bare gjenstår. */
  missed: boolean;
}>;

export type RequirementCell = Readonly<{
  /** «80 %», «1 av 2», «12 av 45 t» eller «Ikke ført». Som deltakeren ser det. */
  value: string;
  done: boolean;
  parts: readonly RequirementPart[];
}>;

export type RequirementColumn = Readonly<{
  id: RequirementId;
  label: string;
  /** Hvor mange deltakere som har fullført kravet. */
  doneCount: number;
}>;

export type RequirementRow = Readonly<{
  complete: boolean;
  cells: ReadonlyMap<RequirementId, RequirementCell>;
}>;

export type RequirementProgress = Readonly<{
  columns: readonly RequirementColumn[];
  rows: ReadonlyMap<string, RequirementRow>;
}>;

export type RequirementSession = Readonly<{ id: string; title: string }>;

export type RequirementAttendance = Readonly<{
  enrollmentId: string;
  sessionId: string;
  plannedMinutes: number;
  presentMinutes: number;
}>;

const LABELS: Readonly<Record<RequirementId, string>> = {
  attendance: "Samlinger",
  pensum: "Pensum",
  practice: "Praksis",
  exams: "Eksamen",
};

/** Timene er ført, men praksisen er ikke godkjent: stolpen blir ikke full. */
const ALMOST = 0.99;

function attendanceCell(
  participant: MatrixParticipant,
  sessions: readonly RequirementSession[],
  records: ReadonlyMap<string, RequirementAttendance>,
): RequirementCell {
  const parts = sessions.map((session) => {
    const record = records.get(`${participant.enrollmentId}:${session.id}`);
    const cell = matrixCell(record);
    return {
      title: session.title,
      note: cell.label,
      fill: record ? record.presentMinutes / record.plannedMinutes : 0,
      missed: cell.state === "absent",
    };
  });
  const recorded = sessions.some((session) =>
    records.has(`${participant.enrollmentId}:${session.id}`),
  );
  const answer = attendanceAnswer({
    recorded,
    percentage: participant.attendancePercentage,
    met: participant.attendanceMet,
  });
  return { value: answer.text, done: answer.done, parts };
}

function pensumCell(
  course: MatrixCourse,
  completed: ReadonlySet<string>,
): RequirementCell {
  const activities = course.activities.filter(({ type }) => isPensumType(type));
  const parts = [
    ...Map.groupBy(activities, ({ moduleTitle }) => moduleTitle.trim()),
  ].map(([title, theme]) => {
    const count = theme.filter(({ id }) => completed.has(id)).length;
    return {
      title,
      note: `${count} av ${theme.length}`,
      fill: count / theme.length,
      missed: false,
    };
  });
  const count = activities.filter(({ id }) => completed.has(id)).length;
  const answer = pensumAnswer(count, activities.length);
  return { value: answer.text, done: answer.done, parts };
}

function practiceCell(
  done: boolean,
  minutes: number,
  requiredMinutes: number | null,
): RequirementCell {
  const fraction = requiredMinutes ? Math.min(1, minutes / requiredMinutes) : 0;
  const hours = requiredMinutes
    ? practiceAnswer(minutes, requiredMinutes, done).text
    : `${formatHours(minutes)} t`;
  return {
    value: hours,
    done,
    parts: [
      {
        title: `${Math.floor(fraction * 100)} %`,
        note: done ? "Godkjent" : "Ikke godkjent",
        fill: done ? 1 : Math.min(ALMOST, fraction),
        missed: false,
      },
    ],
  };
}

export function buildRequirementProgress(
  input: Readonly<{
    course: MatrixCourse;
    sessions: readonly RequirementSession[];
    attendance: readonly RequirementAttendance[];
    practiceMinutes: ReadonlyMap<string, number>;
    requiredPracticeMinutes: number | null;
    /** Påmeldinger med status fullført: alle kravene vises som fullført. */
    issued?: ReadonlySet<string>;
  }>,
): RequirementProgress {
  const { course, sessions } = input;
  const records = new Map(
    input.attendance.map((record) => [
      `${record.enrollmentId}:${record.sessionId}`,
      record,
    ]),
  );
  const practice = course.activities.filter(({ type }) => type === "practice");
  const exams = course.activities.filter(
    ({ type }) => type !== "practice" && !isPensumType(type),
  );
  const hasPensum = course.activities.some(({ type }) => isPensumType(type));

  const rows = new Map<string, RequirementRow>();
  for (const participant of course.participants) {
    const completed = new Set(participant.completed);
    const cells = new Map<RequirementId, RequirementCell>();
    if (sessions.length > 0) {
      cells.set("attendance", attendanceCell(participant, sessions, records));
    }
    if (hasPensum) cells.set("pensum", pensumCell(course, completed));
    if (practice.length > 0) {
      cells.set(
        "practice",
        practiceCell(
          practice.every(({ id }) => completed.has(id)),
          input.practiceMinutes.get(participant.enrollmentId) ?? 0,
          input.requiredPracticeMinutes,
        ),
      );
    }
    if (exams.length > 0) {
      const count = exams.filter(({ id }) => completed.has(id)).length;
      cells.set("exams", {
        value: examAnswer(count, exams.length).text,
        done: count === exams.length,
        parts: exams.map(({ id, title }) => ({
          title,
          note: completed.has(id) ? "Bestått" : "Mangler",
          fill: completed.has(id) ? 1 : 0,
          missed: false,
        })),
      });
    }
    const issued = input.issued?.has(participant.enrollmentId) ?? false;
    if (issued) {
      for (const [id, cell] of cells) {
        cells.set(id, {
          // Oppmøtet beholder prosenten; resten sier «Fullført».
          value: id === "attendance" ? cell.value : ANSWER_DONE,
          done: true,
          parts: cell.parts,
        });
      }
    }
    rows.set(participant.enrollmentId, {
      complete: issued || participant.complete,
      cells,
    });
  }

  const present: RequirementId[] = [];
  if (sessions.length > 0) present.push("attendance");
  if (hasPensum) present.push("pensum");
  if (practice.length > 0) present.push("practice");
  if (exams.length > 0) present.push("exams");
  return {
    columns: present.map((id) => ({
      id,
      label: LABELS[id],
      doneCount: [...rows.values()].filter((row) => row.cells.get(id)?.done)
        .length,
    })),
    rows,
  };
}

const PAGE = 1000;

/** API-et gir høyst 1000 rader om gangen, og et kull kan ha flere økter. */
async function loadPracticeMinutes(
  admin: SupabaseClient,
  courseRunId: string,
): Promise<ReadonlyMap<string, number>> {
  const minutes = new Map<string, number>();
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await admin
      .from("practice_entries")
      .select("id,enrollment_id,minutes")
      .eq("course_run_id", courseRunId)
      .order("id")
      .range(from, from + PAGE - 1);
    if (error) throw new Error(`REQUIREMENT_PROGRESS_FAILED:${error.message}`);
    for (const row of data) {
      minutes.set(
        row.enrollment_id,
        (minutes.get(row.enrollment_id) ?? 0) + row.minutes,
      );
    }
    if (data.length < PAGE) return minutes;
  }
}

/** Kravene er de samme som fullføringen bruker: obligatoriske `regular`. */
export async function loadRequirementProgress(
  admin: SupabaseClient,
  courseRunId: string,
  course: MatrixCourse,
  issued?: ReadonlySet<string>,
): Promise<RequirementProgress> {
  const practiceIds = course.activities
    .filter(({ type }) => type === "practice")
    .map(({ id }) => id);
  const [sessions, practiceMinutes, definitions] = await Promise.all([
    admin
      .from("course_sessions")
      .select(
        "id,title,attendance_records!attendance_records_session_course_fk(enrollment_id,planned_minutes,present_minutes)",
      )
      .eq("course_run_id", courseRunId)
      .eq("is_required", true)
      .eq("session_type", "regular")
      .order("starts_at"),
    loadPracticeMinutes(admin, courseRunId),
    admin
      .from("practice_definitions")
      .select("required_minutes")
      .in("activity_id", practiceIds),
  ]);
  for (const { error } of [sessions, definitions]) {
    if (error) throw new Error(`REQUIREMENT_PROGRESS_FAILED:${error.message}`);
  }
  return buildRequirementProgress({
    course,
    issued,
    sessions: sessions.data ?? [],
    attendance: (sessions.data ?? []).flatMap((session) =>
      session.attendance_records.map((record) => ({
        enrollmentId: record.enrollment_id as string,
        sessionId: session.id as string,
        plannedMinutes: record.planned_minutes as number,
        presentMinutes: record.present_minutes as number,
      })),
    ),
    practiceMinutes,
    requiredPracticeMinutes:
      (definitions.data ?? []).reduce(
        (sum, row) => sum + (row.required_minutes as number),
        0,
      ) || null,
  });
}
