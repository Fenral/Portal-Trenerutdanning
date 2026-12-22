import type { SupabaseClient } from "@supabase/supabase-js";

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

import { studyPlanExam, studyPlanFor, type StudyPlan } from "./study-plans";

/**
 * Kravene til autorisasjon (godkjent Trener 1, 2 eller 3) som en sjekkliste:
 * én linje per krav i studieplanen, med hake, hvor langt deltakeren har
 * kommet og lenke dit kravet gjøres.
 */
export type RequirementGate = Readonly<{
  id: "attendance" | "pensum" | "practice" | "exams";
  title: string;
  done: boolean;
  /** «85 % · 2 av 2 samlinger ført», «46,5 av 75 t» osv. */
  progress: string;
  href: string;
}>;

export type ExamView = Readonly<{
  id: string;
  title: string;
  description: string | null;
  done: boolean;
  /** «Til vurdering», «Ikke bestått», «Registreres av kurslærer» … */
  note: string | null;
  /** Null når kurslæreren registrerer eksamenen (ingen innlevering). */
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

function attendanceGate(
  plan: StudyPlan,
  total: MatrixRowTotal | null,
  courseRunId: string,
): RequirementGate {
  let progress = "";
  if (total?.recorded) {
    progress = `${total.percentage} %`;
  }
  return {
    id: "attendance",
    title: "Oppmøte",
    done: Boolean(total?.complete && total.meetsRequirement),
    progress,
    href: withCourseScope("/student/sessions", courseRunId),
  };
}

export function buildStudyPlanView(
  learningPath: StudentLearningPathView,
  attendance: MatrixRowTotal | null,
): StudyPlanView | null {
  const plan = studyPlanFor(learningPath.level);
  if (!plan) return null;
  const { courseRunId } = learningPath;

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
    note: activity.exam ? examNote(activity) : activityNote(activity),
    href: activity.exam?.registeredByTeacher
      ? null
      : `${withCourseScope(`/student/assignments/${activity.id}`, courseRunId)}${
          courseRunId ? "&" : "?"
        }fra=studieplan`,
  }));

  const gates: RequirementGate[] = [
    attendanceGate(plan, attendance, courseRunId),
    {
      id: "pensum",
      title: "Pensum",
      done: pensum.length > 0 && pensumDone === pensum.length,
      progress: `${pensumDone} av ${pensum.length}`,
      href: `/student/courses/${courseRunId}`,
    },
    {
      id: "practice",
      title: "Praksis i klubb",
      done: practice?.completed ?? false,
      progress: practiceProgress,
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
