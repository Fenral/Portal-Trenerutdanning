import type { SupabaseClient } from "@supabase/supabase-js";

import {
  loadEnrollmentAttempts,
  type ActivityAttempt,
} from "@/features/assessment/attempts";
import { loadStudentAttendanceOverview } from "@/features/attendance/student-data";
import type { MatrixRowTotal } from "@/features/attendance/matrix";
import { withCourseScope } from "@/features/courses/my-courses";
import {
  activityNote,
  examNote,
  practiceHref,
} from "@/features/learning/activity-links";
import { isPensumType } from "@/features/learning/pensum";
import type {
  StudentLearningActivity,
  StudentLearningPathView,
} from "@/features/learning/student-learning-data";

import { attendanceProgress } from "./attendance-progress";
import { studyPlanExam, studyPlanFor, type StudyPlan } from "./study-plans";

/**
 * Læringsløpet (Sivert 29.12.2026): alt som må fullføres, som en sjekkliste.
 * Én linje per krav, med hake, hvor langt deltakeren har kommet, fristen som
 * gjelder og lenke dit kravet gjøres. Kurslæreren ser samme liste med de
 * samme tallene på deltakersiden.
 */
export type RequirementGate = Readonly<{
  id: "attendance" | "pensum" | "practice" | "exams";
  title: string;
  done: boolean;
  /** «92 %, minst 80 %», «45 % · 5 av 11», «46,5 t av 75 t» osv. */
  progress: string;
  /** «Frist 1. nov. 2027», «Ny frist …» eller null når ingen gjelder. */
  deadline: string | null;
  href: string;
}>;

export type ExamView = Readonly<{
  id: string;
  title: string;
  description: string | null;
  done: boolean;
  /** «Til vurdering», «Ikke bestått», «Registreres av Golfforbundet» … */
  note: string | null;
  /** Null når administrator registrerer eksamenen (ingen innlevering). */
  href: string | null;
}>;

export type StudyPlanView = Readonly<{
  plan: StudyPlan;
  gates: readonly RequirementGate[];
  doneCount: number;
  exams: readonly ExamView[];
  /** Arbeidskravene i praksisen, fra læringsløpet. */
  practice: StudentLearningActivity | null;
  courseRunId: string;
  courseTitle: string;
}>;

const HOURS = new Intl.NumberFormat("nb-NO", { maximumFractionDigits: 1 });

function isExam(activity: StudentLearningActivity): boolean {
  return activity.exam !== undefined;
}

const DEADLINE = new Intl.DateTimeFormat("nb-NO", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "Europe/Oslo",
});

/** Pensum i prosent og antall, likt for deltaker og kurslærer. */
export function pensumProgress(done: number, total: number): string {
  if (total === 0) return "Ikke lagt inn";
  return `${Math.round((done / total) * 100)} % · ${done} av ${total}`;
}

/** Fristen som gjelder nå. Etter et brukt forsøk er det en ny frist. */
export function currentDeadline(
  attempt: ActivityAttempt | null,
  done: boolean,
): string | null {
  if (!attempt || done || attempt.pending) return null;
  if (attempt.exhausted) return "Ingen forsøk igjen";
  return `${attempt.attempt > 1 ? "Ny frist" : "Frist"} ${DEADLINE.format(new Date(attempt.deadline))}`;
}

/** Den nærmeste fristen blant dem som gjelder nå. */
export function nearestAttempt(
  attempts: readonly (ActivityAttempt | null)[],
): ActivityAttempt | null {
  return (
    attempts
      .filter((attempt): attempt is ActivityAttempt => attempt !== null)
      .filter((attempt) => !attempt.pending)
      .sort((left, right) =>
        left.exhausted === right.exhausted
          ? Date.parse(left.deadline) - Date.parse(right.deadline)
          : left.exhausted
            ? 1
            : -1,
      )[0] ?? null
  );
}

export function buildStudyPlanView(
  learningPath: StudentLearningPathView,
  attendance: MatrixRowTotal | null,
  attempts: readonly ActivityAttempt[] = [],
): StudyPlanView | null {
  const plan = studyPlanFor(learningPath.level);
  if (!plan) return null;
  const { courseRunId } = learningPath;
  const attemptFor = (activityId: string) =>
    attempts.find((attempt) => attempt.activityId === activityId) ?? null;

  const practice =
    learningPath.activities.find(
      (activity) => activity.activityType === "practice" && activity.required,
    ) ?? null;
  // Obligatoriske innleveringer utenfor eksamenstemaet står sammen med
  // eksamenene, slik de gjør på Eksamen-siden. De er krav, men ikke pensum.
  const examActivities = learningPath.activities.filter(
    (activity) =>
      isExam(activity) ||
      (activity.required && activity.activityType === "assignment"),
  );
  // Samme regel som Pensum-siden, så tallene er like begge steder.
  const pensum = learningPath.activities.filter(
    (activity) => activity.required && isPensumType(activity.activityType),
  );
  const pensumDone = pensum.filter((activity) => activity.completed).length;

  const ticks = practice?.practiceRequirements ?? [];
  const totalTick = ticks.find((tick) => tick.kind === "total");
  const practiceProgress = !practice
    ? "Ikke lagt inn"
    : totalTick?.note
      ? `${totalTick.note.replace(/ ført$/, "")} av ${HOURS.format(plan.practice.totalHours)} t`
      : "";

  const exams: ExamView[] = examActivities.map((activity) => ({
    id: activity.id,
    title: activity.title,
    description:
      activity.description ??
      studyPlanExam(plan, activity.title)?.description ??
      null,
    done: activity.completed,
    note:
      (activity.exam ? examNote(activity) : activityNote(activity)) ??
      currentDeadline(attemptFor(activity.id), activity.completed),
    href: activity.exam?.registeredByTeacher
      ? null
      : `${withCourseScope(`/student/assignments/${activity.id}`, courseRunId)}${
          courseRunId ? "&" : "?"
        }fra=studieplan`,
  }));

  const gates: RequirementGate[] = [
    {
      id: "attendance",
      title: "Oppmøte",
      done: Boolean(attendance?.complete && attendance.meetsRequirement),
      progress: attendanceProgress(
        attendance?.recorded ? attendance.percentage : null,
      ),
      deadline: null,
      href: withCourseScope("/student/sessions", courseRunId),
    },
    {
      id: "pensum",
      title: "Pensum",
      done: pensum.length > 0 && pensumDone === pensum.length,
      progress: pensumProgress(pensumDone, pensum.length),
      deadline: null,
      href: `/student/courses/${courseRunId}`,
    },
    {
      id: "practice",
      title: "Praksis i klubb",
      done: practice?.completed ?? false,
      progress: practiceProgress,
      deadline: practice
        ? currentDeadline(attemptFor(practice.id), practice.completed)
        : null,
      href: practiceHref(courseRunId),
    },
  ];

  if (plan.authorization.exams) {
    gates.push({
      id: "exams",
      title: "Eksamener",
      done: exams.length > 0 && exams.every((exam) => exam.done),
      progress:
        exams.length > 0
          ? `${exams.filter((exam) => exam.done).length} av ${exams.length}`
          : "Ikke lagt inn",
      deadline: currentDeadline(
        nearestAttempt(
          examActivities
            // DAT tas på en samling og har ingen leveringsfrist.
            .filter(
              (activity) =>
                !activity.completed && !activity.exam?.registeredByTeacher,
            )
            .map((activity) => attemptFor(activity.id)),
        ),
        false,
      ),
      href: withCourseScope("/student/assignments", courseRunId),
    });
  }

  return {
    plan,
    gates,
    doneCount: gates.filter((gate) => gate.done).length,
    exams,
    practice,
    courseRunId,
    courseTitle: learningPath.courseTitle,
  };
}

/** Oppmøtet for den innloggede deltakeren, eller null uten førte samlinger. */
export async function loadAttendanceTotal(
  client: SupabaseClient,
  courseRunId: string,
): Promise<MatrixRowTotal | null> {
  const profileResult = await client.rpc("current_profile");
  if (profileResult.error) throw new Error(profileResult.error.message);
  const profileId = (
    (profileResult.data ?? []) as ReadonlyArray<{ profile_id: string }>
  )[0]?.profile_id;
  if (!profileId) return null;
  const overview = await loadStudentAttendanceOverview(
    client,
    profileId,
    courseRunId,
  );
  return overview?.total ?? null;
}

/** Forsøkene og fristene til deltakeren, for listen over. */
export async function loadRequirementAttempts(
  client: SupabaseClient,
  enrollmentId: string,
): Promise<readonly ActivityAttempt[]> {
  return (await loadEnrollmentAttempts(client, [enrollmentId])).all;
}
