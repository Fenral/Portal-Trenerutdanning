import type { SupabaseClient } from "@supabase/supabase-js";

import {
  attemptLabel,
  loadEnrollmentAttempts,
  type ActivityAttempt,
} from "@/features/assessment/attempts";
import { loadStudentAttendanceOverview } from "@/features/attendance/student-data";
import type { StudentAttendanceOverview } from "@/features/attendance/student-overview";
import type { MatrixRowTotal } from "@/features/attendance/matrix";
import { withCourseScope } from "@/features/courses/my-courses";
import {
  activityNote,
  examNote,
  pensumHref,
  practiceHref,
} from "@/features/learning/activity-links";
import { isPensumType } from "@/features/learning/pensum";
import type {
  StudentLearningActivity,
  StudentLearningPathView,
} from "@/features/learning/student-learning-data";

import {
  attendanceAnswer,
  examAnswer,
  minutesFromLabel,
  pensumAnswer,
  practiceAnswer,
} from "./answers";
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
  /** «92 %», «5 av 11», «46,5 av 75 t» osv. */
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

function isExam(activity: StudentLearningActivity): boolean {
  return activity.exam !== undefined;
}

const DEADLINE = new Intl.DateTimeFormat("nb-NO", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "Europe/Oslo",
});

/** Pensum i antall, likt for deltaker og kurslærer (Sivert 29.12.2026). */
export function pensumProgress(done: number, total: number): string {
  return pensumAnswer(done, total).text;
}

/** Fristen som gjelder nå. Etter et brukt forsøk er det en ny frist. */
export function currentDeadline(
  attempt: ActivityAttempt | null,
  done: boolean,
): string | null {
  if (!attempt || done || attempt.pending) return null;
  if (attempt.exhausted) return attemptLabel(attempt);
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
  // Samme regel som pensumView, så tallene er like overalt.
  const pensum = learningPath.activities.filter(
    (activity) => activity.required && isPensumType(activity.activityType),
  );
  const pensumDone = pensum.filter((activity) => activity.completed).length;

  const ticks = practice?.practiceRequirements ?? [];
  const totalTick = ticks.find((tick) => tick.kind === "total");
  // Timekravet kommer fra kurset, ikke fra studieplanen: kurslæreren og
  // administratoren leser det samme tallet.
  const practiceProgress = !practice
    ? "Ikke lagt inn"
    : practiceAnswer(
        minutesFromLabel(totalTick?.note),
        totalTick
          ? minutesFromLabel(totalTick.title)
          : plan.practice.totalHours * 60,
        practice.completed,
      ).text;
  const attendanceGate = attendanceAnswer(
    attendance
      ? {
          recorded: attendance.recorded,
          percentage: attendance.percentage,
          met: attendance.complete && attendance.meetsRequirement,
        }
      : null,
  );
  const passedExams = examActivities.filter(
    (activity) => activity.completed,
  ).length;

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
      done: attendanceGate.done,
      // Bare prosenten her; kravet på 80 % står på Samlinger.
      progress: attendanceGate.text,
      deadline: null,
      href: withCourseScope("/student/sessions", courseRunId),
    },
    {
      id: "pensum",
      title: "Pensum",
      done: pensum.length > 0 && pensumDone === pensum.length,
      progress: pensumProgress(pensumDone, pensum.length),
      deadline: null,
      href: pensumHref(courseRunId),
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
      done: examAnswer(passedExams, exams.length).done,
      progress: examAnswer(passedExams, exams.length).text,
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

/** Oppmøtet for den innloggede deltakeren, samling for samling. */
export async function loadOwnAttendance(
  client: SupabaseClient,
  courseRunId: string,
): Promise<StudentAttendanceOverview | null> {
  const profileResult = await client.rpc("current_profile");
  if (profileResult.error) throw new Error(profileResult.error.message);
  const profileId = (
    (profileResult.data ?? []) as ReadonlyArray<{ profile_id: string }>
  )[0]?.profile_id;
  if (!profileId) return null;
  return loadStudentAttendanceOverview(client, profileId, courseRunId);
}

/** Forsøkene og fristene til deltakeren, for listen over. */
export async function loadRequirementAttempts(
  client: SupabaseClient,
  enrollmentId: string,
): Promise<readonly ActivityAttempt[]> {
  return (await loadEnrollmentAttempts(client, [enrollmentId])).all;
}

/**
 * Alt Hjem og Læringsløp trenger for å gi samme svar: oppmøtet, forsøkene og
 * kravene bygget av dem. Begge sidene henter det her.
 */
export async function loadStudyPlan(
  client: SupabaseClient,
  learningPath: StudentLearningPathView,
): Promise<
  Readonly<{
    attendance: StudentAttendanceOverview | null;
    attempts: readonly ActivityAttempt[];
    view: StudyPlanView | null;
  }>
> {
  const [attendance, attempts] = await Promise.all([
    loadOwnAttendance(client, learningPath.courseRunId),
    loadRequirementAttempts(client, learningPath.enrollmentId),
  ]);
  return {
    attendance,
    attempts,
    view: buildStudyPlanView(learningPath, attendance?.total ?? null, attempts),
  };
}
