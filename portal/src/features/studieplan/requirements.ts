import type { SupabaseClient } from "@supabase/supabase-js";

import { loadStudentAttendanceOverview } from "@/features/attendance/student-data";
import type { MatrixRowTotal } from "@/features/attendance/matrix";
import { ATTENDANCE_NOT_RECORDED } from "@/features/attendance/student-overview";
import { withCourseScope } from "@/features/courses/my-courses";
import {
  examNote,
  practiceHref,
  themeHref,
} from "@/features/learning/activity-links";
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
  /** Kravet med studieplanens ord. */
  rule: string;
  done: boolean;
  /** «85 % · 2 av 2 samlinger ført», «46,5 av 75 t» osv. */
  progress: string;
  href: string;
  linkLabel: string;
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
  let progress = `Oppmøte ${ATTENDANCE_NOT_RECORDED.toLowerCase()}`;
  if (total?.recorded) {
    progress = total.complete
      ? `${total.percentage} %`
      : `${total.percentage} % så langt · ${total.recordedCount} av ${total.sessionCount} samlinger registrert`;
  }
  return {
    id: "attendance",
    title: "Oppmøte",
    rule: plan.authorization.attendance,
    done: Boolean(total?.complete && total.meetsRequirement),
    progress,
    href: withCourseScope("/student/sessions", courseRunId),
    linkLabel: "Samlinger",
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
  const examActivities = learningPath.activities.filter(isExam);
  // Pensum = alt obligatorisk i læringsløpet som ikke er praksis eller eksamen.
  const pensum = learningPath.activities.filter(
    (activity) =>
      activity.required &&
      activity.activityType !== "practice" &&
      !isExam(activity),
  );
  const pensumDone = pensum.filter((activity) => activity.completed).length;

  const ticks = practice?.practiceRequirements ?? [];
  const totalTick = ticks.find((tick) => tick.kind === "total");
  const mandatory = ticks.filter((tick) => tick.kind === "mandatory");
  const electivesApproved = ticks.filter(
    (tick) => tick.kind === "elective" && tick.done,
  ).length;
  const practiceProgress = practice
    ? [
        totalTick?.note
          ? `${totalTick.note.replace(/ ført$/, "")} av ${HOURS.format(plan.practice.totalHours)} t`
          : null,
        mandatory.length > 0
          ? `${mandatory.filter((tick) => tick.done).length} av ${mandatory.length} obligatoriske`
          : null,
        plan.practice.electivesRequired > 0 && ticks.length > 0
          ? `${Math.min(electivesApproved, plan.practice.electivesRequired)} av ${plan.practice.electivesRequired} valgfrie`
          : null,
      ]
        .filter(Boolean)
        .join(" · ") || "Ikke startet"
    : "Praksis er ikke lagt inn i læringsløpet ennå";

  const exams: ExamView[] = examActivities.map((activity) => ({
    id: activity.id,
    title: activity.title,
    description:
      activity.description ??
      studyPlanExam(plan, activity.title)?.description ??
      null,
    done: activity.completed,
    note: examNote(activity),
    href: activity.exam?.registeredByTeacher
      ? null
      : `${withCourseScope(`/student/assignments/${activity.id}`, courseRunId)}${
          courseRunId ? "&" : "?"
        }fra=studieplan`,
  }));
  const examModuleId = examActivities[0]?.moduleId ?? null;

  const gates: RequirementGate[] = [
    attendanceGate(plan, attendance, courseRunId),
    {
      id: "pensum",
      title: "Pensum",
      rule: plan.authorization.pensum,
      done: pensum.length > 0 && pensumDone === pensum.length,
      progress: `${pensumDone} av ${pensum.length} pensumaktiviteter fullført`,
      href: `/student/courses/${courseRunId}`,
      linkLabel: "Pensum",
    },
    {
      id: "practice",
      title: "Praksis i klubb",
      rule: plan.authorization.practice,
      done: practice?.completed ?? false,
      progress: practiceProgress,
      href: practiceHref(courseRunId),
      linkLabel: "Praksis",
    },
  ];

  if (plan.authorization.exams) {
    gates.push({
      id: "exams",
      title: "Eksamener",
      rule: plan.authorization.exams,
      done: exams.length > 0 && exams.every((exam) => exam.done),
      progress:
        exams.length > 0
          ? `${exams.filter((exam) => exam.done).length} av ${exams.length} bestått`
          : "Ikke lagt inn i læringsløpet ennå",
      href: examModuleId
        ? themeHref(courseRunId, examModuleId)
        : `/student/courses/${courseRunId}`,
      linkLabel: "Eksamen",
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
