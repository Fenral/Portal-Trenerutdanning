import {
  isExamModuleTitle,
  studyPlanExam,
  studyPlanFor,
} from "@/features/studieplan/study-plans";
import type { SupabaseClient } from "@supabase/supabase-js";

import {
  getActivityAccess,
  type ActivityAccess,
  type ActivityPrerequisite,
} from "./access";
import { getNextActivity } from "./next-activity";
import {
  latestSubmissionStateByActivity,
  submissionOutcome,
  type StudentSubmissionState,
} from "./submission-state";
import { calculateProgress } from "./progress";
import { loadPracticePlan } from "@/features/practice/plan-data";
import {
  formatHours,
  requirementState,
  requirementStateLabels,
  summarizePlan,
} from "@/features/practice/plan-model";

type EnrollmentRow = Readonly<{
  id: string;
  course_run_id: string;
  status: "active" | "completed";
}>;

type CourseRunRow = Readonly<{
  id: string;
  title: string;
  start_year: number;
  // PostgREST gir en enkelt rad for en fremmednøkkel, men typen kan være liste.
  course_templates:
    | Readonly<{ level: number }>
    | ReadonlyArray<Readonly<{ level: number }>>
    | null;
}>;

type LearningPathRow = Readonly<{
  id: string;
  course_run_id: string;
  title: string;
}>;

type ModuleRow = Readonly<{
  id: string;
  learning_path_id: string;
  title: string;
  description: string | null;
  sort_order: number;
  before_session_number: number | null;
}>;

type ActivityRow = Readonly<{
  id: string;
  module_id: string;
  title: string;
  description: string | null;
  activity_type:
    | "lesson"
    | "quiz"
    | "knowledge_test"
    | "assignment"
    | "practice"
    | "attendance";
  completion_mode:
    | "manual"
    | "reach_end"
    | "quiz_pass"
    | "submission_approved"
    | "practice_approved"
    | "attendance_met";
  content_item_id: string | null;
  external_url: string | null;
  learning_objectives: readonly string[] | null;
  required: boolean;
  weight: number;
  sort_order: number;
}>;

type PrerequisiteRow = Readonly<{
  activity_id: string;
  prerequisite_activity_id: string;
}>;

type CompletionRow = Readonly<{
  activity_id: string;
}>;

type ProgressRow = Readonly<{
  percentage: number;
  completed_required_count: number;
  total_required_count: number;
}>;

type ContentBindingRow = Readonly<{
  content_item_id: string;
  content_revision_id: string;
}>;

export type { StudentSubmissionState } from "./submission-state";

type AssignmentStatusRow = Readonly<{
  activity_id: string;
  status: string;
  current_version_number: number;
}>;

type PracticeStatusRow = Readonly<{
  activity_id: string;
  status: string;
  version_number: number;
}>;

export type StudentLearningActivity = Readonly<{
  id: string;
  moduleId: string;
  moduleTitle: string;
  title: string;
  description: string | null;
  activityType: ActivityRow["activity_type"];
  completionMode: ActivityRow["completion_mode"];
  contentItemId: string | null;
  contentRevisionId: string | null;
  /** Pensum som ligger utenfor portalen (Trenerløypa); åpnes i ny fane. */
  externalUrl: string | null;
  learningObjectives: readonly string[];
  /**
   * Satt på kontrollspørsmål som hører til pensumet rett foran i samme
   * modul. Flatene viser da de to som ett tema: lenken og haken.
   */
  pensumActivityId: string | null;
  required: boolean;
  completed: boolean;
  access: ActivityAccess;
  /** Satt når arbeid er levert og ikke ferdig vurdert. */
  submissionState: StudentSubmissionState | null;
  sortOrder: number;
  /**
   * Arbeidskravene i praksis i klubb (Trener 1 og 2): én hake per krav i
   * læringsløpet. Tom eller utelatt for praksis uten krav.
   */
  practiceRequirements?: readonly PracticeRequirementTick[];
  practiceElectives?: Readonly<{ required: number; available: number }>;
  /**
   * Satt på innleveringer i temaet «Eksamen». Noen eksamener (DAT) leveres
   * ikke, men registreres av kurslæreren.
   */
  exam?: Readonly<{ registeredByTeacher: boolean }>;
}>;

export type PracticeRequirementTick = Readonly<{
  id: string;
  title: string;
  kind: "mandatory" | "elective" | "total";
  done: boolean;
  note: string | null;
}>;

export type StudentLearningModule = Readonly<{
  id: string;
  title: string;
  description: string | null;
  sortOrder: number;
  /**
   * Temaet skal være lest før denne samlingen (1 = første). Null eller
   * utelatt betyr at det kan tas når som helst.
   */
  beforeSessionNumber?: number | null;
  completedCount: number;
  totalCount: number;
  activities: readonly StudentLearningActivity[];
}>;

export type StudentLearningPathView = Readonly<{
  id: string;
  courseRunId: string;
  courseTitle: string;
  startYear: number;
  /** Trener 1, 2 eller 3; null når kursmalen mangler. */
  level: 1 | 2 | 3 | null;
  title: string;
  enrollmentId: string;
  percentage: number;
  completedRequiredCount: number;
  totalRequiredCount: number;
  modules: readonly StudentLearningModule[];
  activities: readonly StudentLearningActivity[];
  nextActivity: StudentLearningActivity | null;
}>;

function assertNoQueryError(
  error: { code?: string; message: string } | null,
): void {
  if (error) {
    throw new Error(
      `STUDENT_LEARNING_QUERY_FAILED:${error.code ?? "UNKNOWN"}:${error.message}`,
    );
  }
}

async function loadEnrollment(
  client: SupabaseClient,
  courseRunId?: string,
): Promise<EnrollmentRow | null> {
  // `enrollments`-policyen gir SELECT også til kursstab og administratorer, så
  // uten profilfilteret kunne en lærer på /student/assignments få en tilfeldig
  // deltakers innleveringer presentert som sine egne.
  const profileResult = await client.rpc("current_profile");
  assertNoQueryError(profileResult.error);
  const profileId = (
    (profileResult.data ?? []) as ReadonlyArray<{ profile_id: string }>
  )[0]?.profile_id;
  if (!profileId) return null;

  let query = client
    .from("enrollments")
    .select("id,course_run_id,status")
    .eq("profile_id", profileId)
    .in("status", ["active", "completed"])
    // Uten et eksplisitt kurs må valget være entydig: en student med både et
    // aktivt og et fullført kurs skal lande i det aktive, ikke i et vilkårlig
    // av dem. `enrollment_status`-enumet har 'active' før 'completed', og id
    // bryter eventuell rest-likhet.
    //
    // MERK: med to AKTIVE kurs er dette fortsatt bare «den første». Flatene
    // som kan ha flere kurs sender derfor alltid `courseRunId` fra URL-en
    // (COURSE_SCOPE_PARAM); denne rekkefølgen er kun reserven.
    .order("status", { ascending: true })
    .order("id", { ascending: true })
    .limit(1);

  if (courseRunId) {
    query = query.eq("course_run_id", courseRunId);
  }

  const { data, error } = await query.maybeSingle();
  assertNoQueryError(error);

  return data as EnrollmentRow | null;
}

export async function loadStudentLearningPath(
  client: SupabaseClient,
  courseRunId?: string,
): Promise<StudentLearningPathView | null> {
  const enrollment = await loadEnrollment(client, courseRunId);
  if (!enrollment) return null;

  const [courseResult, pathResult] = await Promise.all([
    client
      .from("course_runs")
      .select("id,title,start_year,course_templates(level)")
      .eq("id", enrollment.course_run_id)
      .maybeSingle(),
    client
      .from("learning_paths")
      .select("id,course_run_id,title")
      .eq("course_run_id", enrollment.course_run_id)
      .eq("status", "published")
      .maybeSingle(),
  ]);

  assertNoQueryError(courseResult.error);
  assertNoQueryError(pathResult.error);
  if (!courseResult.data || !pathResult.data) return null;

  const course = courseResult.data as CourseRunRow;
  const path = pathResult.data as LearningPathRow;
  const template = Array.isArray(course.course_templates)
    ? course.course_templates[0]
    : course.course_templates;
  const level =
    template?.level === 1 || template?.level === 2 || template?.level === 3
      ? template.level
      : null;
  const studyPlan = studyPlanFor(level);

  const [
    modulesResult,
    activitiesResult,
    prerequisitesResult,
    completionsResult,
    progressResult,
    bindingsResult,
    assignmentSubmissionsResult,
    practiceSubmissionsResult,
    examResultsResult,
  ] = await Promise.all([
    client
      .from("modules")
      .select(
        "id,learning_path_id,title,description,sort_order,before_session_number",
      )
      .eq("learning_path_id", path.id)
      .order("sort_order"),
    client
      .from("activities")
      .select(
        "id,module_id,title,description,activity_type,completion_mode,content_item_id,external_url,learning_objectives,required,weight,sort_order",
      )
      .eq("learning_path_id", path.id),
    client
      .from("activity_prerequisites")
      .select("activity_id,prerequisite_activity_id")
      .eq("learning_path_id", path.id),
    client
      .from("activity_completions")
      .select("activity_id")
      .eq("enrollment_id", enrollment.id)
      .eq("learning_path_id", path.id),
    client
      .from("enrollment_progress")
      .select("percentage,completed_required_count,total_required_count")
      .eq("enrollment_id", enrollment.id)
      .eq("learning_path_id", path.id)
      .maybeSingle(),
    client
      .from("course_content_bindings")
      .select("content_item_id,content_revision_id")
      .eq("course_run_id", enrollment.course_run_id),
    // Innsendt arbeid: brukes både til «Til vurdering» i oversikten og til å
    // holde slike aktiviteter unna «Anbefalt neste steg».
    client
      .from("assignment_submissions")
      .select("activity_id,status,current_version_number")
      .eq("enrollment_id", enrollment.id),
    client
      .from("practice_submissions")
      .select("activity_id,status,version_number")
      .eq("enrollment_id", enrollment.id),
    // Eksamener uten innlevering (DAT): kurslæreren registrerer resultatet.
    client
      .from("exam_results")
      .select("activity_id,passed")
      .eq("enrollment_id", enrollment.id)
      .order("recorded_at", { ascending: false })
      .order("id", { ascending: false }),
  ]);

  for (const result of [
    modulesResult,
    activitiesResult,
    prerequisitesResult,
    completionsResult,
    progressResult,
    bindingsResult,
    assignmentSubmissionsResult,
    practiceSubmissionsResult,
    examResultsResult,
  ]) {
    assertNoQueryError(result.error);
  }
  // Siste registrering per eksamen; «ikke godkjent» leses som stryk.
  const failedExamIds = new Set<string>();
  const seenExamIds = new Set<string>();
  for (const row of (examResultsResult.data ?? []) as ReadonlyArray<{
    activity_id: string;
    passed: boolean;
  }>) {
    if (seenExamIds.has(row.activity_id)) continue;
    seenExamIds.add(row.activity_id);
    if (!row.passed) failedExamIds.add(row.activity_id);
  }

  // Bare nyeste versjon teller: en eldre «må utbedres» skal ikke overskrive en
  // nyere innsending (SOL #5, P1).
  const submissionStatusByActivity = latestSubmissionStateByActivity([
    ...((assignmentSubmissionsResult.data ?? []) as AssignmentStatusRow[]).map(
      (row) => ({
        activityId: row.activity_id,
        status: row.status,
        version: row.current_version_number,
      }),
    ),
    ...((practiceSubmissionsResult.data ?? []) as PracticeStatusRow[]).map(
      (row) => ({
        activityId: row.activity_id,
        status: row.status,
        version: row.version_number,
      }),
    ),
  ]);

  const modules = (modulesResult.data ?? []) as ModuleRow[];
  const activities = (activitiesResult.data ?? []) as ActivityRow[];
  const prerequisiteRows = (prerequisitesResult.data ??
    []) as PrerequisiteRow[];
  const completedIds = new Set(
    ((completionsResult.data ?? []) as CompletionRow[]).map(
      (completion) => completion.activity_id,
    ),
  );
  const revisionByContentItem = new Map(
    ((bindingsResult.data ?? []) as ContentBindingRow[]).map((binding) => [
      binding.content_item_id,
      binding.content_revision_id,
    ]),
  );
  const titleByActivityId = new Map(
    activities.map((activity) => [activity.id, activity.title]),
  );
  const prerequisites: ActivityPrerequisite[] = prerequisiteRows.map(
    (prerequisite) => ({
      activityId: prerequisite.activity_id,
      prerequisiteActivityId: prerequisite.prerequisite_activity_id,
      title:
        titleByActivityId.get(prerequisite.prerequisite_activity_id) ??
        "tidligere aktivitet",
    }),
  );

  // Praksis i klubb: kravene vises som egne haker under praksisen.
  const practiceTicks = new Map<string, readonly PracticeRequirementTick[]>();
  const practiceElectives = new Map<
    string,
    Readonly<{ required: number; available: number }>
  >();
  await Promise.all(
    activities
      .filter((activity) => activity.activity_type === "practice")
      .map(async (activity) => {
        try {
          const plan = await loadPracticePlan(client, activity.id);
          if (plan.requirements.length === 0) return;
          const summary = summarizePlan(plan);
          const ticks: PracticeRequirementTick[] = plan.requirements
            .filter((requirement) => requirement.chosen)
            .map((requirement) => {
              const state = requirementState(requirement);
              return {
                id: requirement.id,
                title: requirement.title,
                kind: requirement.kind,
                done: state === "approved",
                note:
                  state === "approved" || state === "not_started"
                    ? null
                    : requirementStateLabels[state],
              };
            });
          const electivesMissing = Math.max(
            0,
            plan.electivesRequired -
              plan.requirements.filter(
                (requirement) =>
                  requirement.kind === "elective" && requirement.chosen,
              ).length,
          );
          for (let index = 0; index < electivesMissing; index += 1) {
            ticks.push({
              id: `velg-${index}`,
              title: "Valgfritt krav, ikke valgt ennå",
              kind: "elective",
              done: false,
              note: null,
            });
          }
          ticks.push({
            id: "total",
            title: `${formatHours(plan.requiredMinutes)} timer totalt`,
            kind: "total",
            done: summary.remainingMinutes === 0,
            note: `${formatHours(summary.totalMinutes)} t ført`,
          });
          practiceTicks.set(activity.id, ticks);
          practiceElectives.set(activity.id, {
            required: plan.electivesRequired,
            available: plan.requirements.filter(
              (requirement) => requirement.kind === "elective",
            ).length,
          });
        } catch {
          // Uten plan vises praksisen som én aktivitet, som før.
        }
      }),
  );

  const moduleViews: StudentLearningModule[] = modules.map((module) => {
    const moduleActivities = activities
      .filter((activity) => activity.module_id === module.id)
      .sort((left, right) => left.sort_order - right.sort_order)
      .map<StudentLearningActivity>((activity, index, sorted) => ({
        id: activity.id,
        moduleId: module.id,
        moduleTitle: module.title,
        title: activity.title,
        description: activity.description,
        activityType: activity.activity_type,
        completionMode: activity.completion_mode,
        contentItemId: activity.content_item_id,
        contentRevisionId: activity.content_item_id
          ? (revisionByContentItem.get(activity.content_item_id) ?? null)
          : null,
        externalUrl: activity.external_url,
        learningObjectives: activity.learning_objectives ?? [],
        pensumActivityId:
          activity.activity_type === "quiz" && sorted[index - 1]?.external_url
            ? sorted[index - 1].id
            : null,
        required: activity.required,
        completed: completedIds.has(activity.id),
        access: getActivityAccess(activity.id, completedIds, prerequisites),
        submissionState:
          submissionStatusByActivity.get(activity.id) ??
          (failedExamIds.has(activity.id) ? "graded" : null),
        sortOrder: activity.sort_order,
        practiceRequirements: practiceTicks.get(activity.id),
        practiceElectives: practiceElectives.get(activity.id),
        exam:
          activity.activity_type === "assignment" &&
          isExamModuleTitle(module.title)
            ? {
                registeredByTeacher:
                  studyPlanExam(studyPlan, activity.title)
                    ?.registeredByTeacher ?? false,
              }
            : undefined,
      }));
    const requiredActivities = moduleActivities.filter(
      (activity) => activity.required,
    );

    return {
      id: module.id,
      title: module.title,
      description: module.description,
      sortOrder: module.sort_order,
      beforeSessionNumber: module.before_session_number,
      completedCount: requiredActivities.filter(
        (activity) => activity.completed,
      ).length,
      totalCount: requiredActivities.length,
      activities: moduleActivities,
    };
  });
  const activityViews = moduleViews.flatMap((module) => module.activities);
  const nextActivity = getNextActivity(
    activityViews.filter((activity) => activity.required),
    completedIds,
    prerequisites,
    // Hvilke vedtak som tar aktiviteten ut av studentens hender leses av den
    // delte rangstigen, ikke av en statusliste her: «Til vurdering» og
    // «godkjent» ligger ferdig hos læreren, og «graded» uten fullføring
    // (typisk F) kan ikke leveres på nytt før læreren gjenåpner — alle tre
    // ville pekt inn i en blindvei. Bare «må utbedres» er studentens ball.
    new Set(
      activityViews
        .filter((activity) => {
          const outcome = submissionOutcome(
            activity.completed,
            activity.submissionState,
          );
          return outcome !== null && outcome !== "revision_required";
        })
        .map((activity) => activity.id),
    ),
  );
  const storedProgress = progressResult.data as ProgressRow | null;
  const calculatedProgress = calculateProgress(activities, completedIds);

  return {
    id: path.id,
    courseRunId: course.id,
    courseTitle: course.title,
    startYear: course.start_year,
    level,
    title: path.title,
    enrollmentId: enrollment.id,
    percentage: storedProgress?.percentage ?? calculatedProgress.percentage,
    completedRequiredCount:
      storedProgress?.completed_required_count ??
      activities.filter(
        (activity) => activity.required && completedIds.has(activity.id),
      ).length,
    totalRequiredCount:
      storedProgress?.total_required_count ??
      activities.filter((activity) => activity.required).length,
    modules: moduleViews,
    activities: activityViews,
    nextActivity,
  };
}

export async function loadStudentActivity(
  client: SupabaseClient,
  courseRunId: string,
  activityId: string,
): Promise<Readonly<{
  learningPath: StudentLearningPathView;
  activity: StudentLearningActivity;
}> | null> {
  const learningPath = await loadStudentLearningPath(client, courseRunId);
  const activity = learningPath?.activities.find(
    (candidate) => candidate.id === activityId,
  );

  return learningPath && activity ? { learningPath, activity } : null;
}
