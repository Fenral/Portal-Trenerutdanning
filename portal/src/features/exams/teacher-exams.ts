import type { SupabaseClient } from "@supabase/supabase-js";

import { loadCoursePracticeStatus } from "@/features/practice/supervisor-status";
import {
  practiceStage,
  practiceStageLabels,
} from "@/features/practice/supervisor-link";
import type { StatusTone } from "@/components/ui/Status";
import {
  attemptLabel,
  loadEnrollmentAttempts,
  type ActivityAttempt,
} from "@/features/assessment/attempts";
import { studyPlanExam, studyPlanFor } from "@/features/studieplan/study-plans";

/**
 * Oversikten over eksamen og praksis for kullet, for kurslærer og
 * administrator. Eksamener med innlevering vurderes på innleveringen;
 * eksamener uten (DAT) registreres. Bare administrator gjør det
 * (Sivert 29.12.2026), kurslæreren ser resultatet.
 */

type RawResult = Readonly<{
  passed: boolean;
  comment: string | null;
  recordedAt: string;
}>;

type RawOverview = Readonly<{
  exams: ReadonlyArray<{ id: string; title: string }>;
  practice: { id: string; title: string } | null;
  students: ReadonlyArray<{
    enrollmentId: string;
    name: string;
    practice: { completed: boolean; status: string | null } | null;
    exams: ReadonlyArray<{
      activityId: string;
      completed: boolean;
      submissionId: string | null;
      submissionStatus: string | null;
      result: RawResult | null;
    }>;
  }>;
}>;

export type ExamCell = Readonly<{
  activityId: string;
  label: string;
  tone: StatusTone;
  /** Registreres uten innlevering (DAT). */
  registerHere: boolean;
  passed: boolean;
  /** Innleveringen, når den finnes. */
  submissionId: string | null;
  comment: string | null;
  /** Fristen for forsøket som er i gang, når noe skal leveres. */
  deadline: string | null;
  /** «Forsøk 2 av 3», til eksamenen er godkjent. */
  attempt: string | null;
  /** Det forsøket «Gyldig fravær» gir tilbake. Null når det ikke går nå. */
  reopen: Readonly<{ attempt: number; exhausted: boolean }> | null;
}>;

export type ExamOverviewRow = Readonly<{
  enrollmentId: string;
  name: string;
  practice: Readonly<{
    label: string;
    tone: StatusTone;
    activityId: string;
  }> | null;
  exams: readonly ExamCell[];
}>;

export type ExamOverview = Readonly<{
  exams: ReadonlyArray<{ id: string; title: string; registerHere: boolean }>;
  hasPractice: boolean;
  rows: readonly ExamOverviewRow[];
}>;

function practiceCell(
  practice: { completed: boolean; status: string | null } | null,
  signoffPending: boolean,
): { label: string; tone: StatusTone } {
  if (practice?.completed) return { label: "Godkjent", tone: "success" };
  const stage = practiceStage({
    submissionStatus: practice?.status ?? null,
    signoffPending,
    ready: false,
  });
  return {
    label: practiceStageLabels[stage],
    tone:
      stage === "declined" ? "error" : stage === "open" ? "neutral" : "info",
  };
}

function examCell(
  exam: RawOverview["students"][number]["exams"][number],
  registerHere: boolean,
  attempt: ActivityAttempt | null,
): ExamCell {
  const base = {
    activityId: exam.activityId,
    registerHere,
    passed: exam.completed,
    comment: exam.result?.comment ?? null,
    attempt: attempt && !exam.completed ? attemptLabel(attempt) : null,
    deadline:
      attempt &&
      !attempt.exhausted &&
      !exam.completed &&
      !registerHere &&
      (exam.submissionStatus === null ||
        exam.submissionStatus === "draft" ||
        exam.submissionStatus === "revision_required")
        ? attempt.deadline
        : null,
    submissionId: exam.submissionId,
    reopen:
      attempt && !attempt.pending && !exam.completed
        ? {
            attempt: attempt.exhausted
              ? attempt.attempt
              : Math.max(attempt.attempt - 1, 1),
            exhausted: attempt.exhausted,
          }
        : null,
  };
  if (exam.completed) return { ...base, label: "Bestått", tone: "success" };
  if (attempt?.reopened) {
    return {
      ...base,
      label: attempt.reopened === "absence" ? "Gyldig fravær" : "Nytt forsøk",
      tone: "info",
    };
  }
  if (exam.result && !exam.result.passed) {
    return { ...base, label: "Ikke bestått", tone: "error" };
  }
  if (exam.submissionStatus === "submitted") {
    return { ...base, label: "Til vurdering", tone: "info" };
  }
  if (
    exam.submissionStatus === "revision_required" ||
    exam.submissionStatus === "graded"
  ) {
    return { ...base, label: "Ikke bestått", tone: "error" };
  }
  return {
    ...base,
    label: registerHere ? "Ikke registrert" : "Ikke levert",
    tone: "neutral",
  };
}

export async function loadExamOverview(
  client: SupabaseClient,
  courseRunId: string,
): Promise<ExamOverview> {
  const [overviewResult, runResult] = await Promise.all([
    client.rpc("get_course_exam_overview", {
      target_course_run_id: courseRunId,
    }),
    client
      .from("course_runs")
      .select("course_templates(level)")
      .eq("id", courseRunId)
      .maybeSingle(),
  ]);
  if (overviewResult.error) {
    throw new Error(
      `EXAM_OVERVIEW_LOAD_FAILED:${overviewResult.error.message}`,
    );
  }
  if (runResult.error) {
    throw new Error(`EXAM_OVERVIEW_LOAD_FAILED:${runResult.error.message}`);
  }
  const raw = overviewResult.data as RawOverview;
  const template = (
    runResult.data as {
      course_templates: { level: number } | { level: number }[] | null;
    } | null
  )?.course_templates;
  const level = Array.isArray(template) ? template[0]?.level : template?.level;
  const [attempts, practiceStatus] = await Promise.all([
    loadEnrollmentAttempts(
      client,
      raw.students.map((student) => student.enrollmentId),
    ),
    raw.practice ? loadCoursePracticeStatus(client, courseRunId) : null,
  ]);
  const plan = studyPlanFor(level);
  const exams = raw.exams.map((exam) => ({
    ...exam,
    registerHere: studyPlanExam(plan, exam.title)?.registeredByTeacher ?? false,
  }));
  const registerHere = new Map(
    exams.map((exam) => [exam.id, exam.registerHere]),
  );

  return {
    exams,
    hasPractice: raw.practice !== null,
    rows: raw.students.map((student) => ({
      enrollmentId: student.enrollmentId,
      name: student.name,
      practice: raw.practice
        ? {
            ...practiceCell(
              student.practice,
              practiceStatus?.get(student.enrollmentId)?.signoffPending ??
                false,
            ),
            activityId: raw.practice.id,
          }
        : null,
      exams: student.exams.map((exam) =>
        examCell(
          exam,
          registerHere.get(exam.activityId) ?? false,
          attempts.find(student.enrollmentId, exam.activityId),
        ),
      ),
    })),
  };
}

export async function recordExamResult(
  client: SupabaseClient,
  input: Readonly<{
    enrollmentId: string;
    activityId: string;
    passed: boolean;
    comment: string;
  }>,
): Promise<void> {
  const { error } = await client.rpc("record_exam_result", {
    target_enrollment_id: input.enrollmentId,
    target_activity_id: input.activityId,
    target_passed: input.passed,
    target_comment: input.comment || null,
  });
  if (error) throw new Error(`EXAM_RESULT_FAILED:${error.message}`);
}

export async function grantExamDeadline(
  client: SupabaseClient,
  input: Readonly<{
    enrollmentId: string;
    activityId: string;
    deadline: string;
    reason: string;
  }>,
): Promise<void> {
  const { error } = await client.rpc("grant_assignment_deadline", {
    target_enrollment_id: input.enrollmentId,
    target_activity_id: input.activityId,
    target_deadline: input.deadline,
    target_reason: input.reason,
  });
  if (error) throw new Error(`EXAM_DEADLINE_FAILED:${error.message}`);
}
