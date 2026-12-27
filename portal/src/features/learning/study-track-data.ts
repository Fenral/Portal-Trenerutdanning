import type { SupabaseClient } from "@supabase/supabase-js";

import { loadEnrollmentAttempts } from "@/features/assessment/attempts";
import { withCourseScope } from "@/features/courses/my-courses";

import { buildRequirementInputs } from "./course-requirements";
import type { StudentLearningPathView } from "./student-learning-data";
import {
  buildStudyTrack,
  type StudyTrackView,
  type TrackRequirementInput,
  type TrackState,
} from "./study-track";
import { submissionOutcome } from "./submission-state";

type SessionRow = Readonly<{
  id: string;
  title: string;
  starts_at: string;
  ends_at: string;
  location_text: string | null;
}>;

/**
 * Læringsløpet skal være fullført innen 1. november, samme frist som
 * praksisen. Går kurset over to sesonger (Trener 3), er det 1. november etter
 * siste samling: fristen kan ikke gå ut mens kurset fortsatt pågår.
 * Brukes bare når løpet ikke har praksis med egen frist.
 */
export function learningPathDeadline(
  startYear: number,
  lastSessionEndsAt: Date | null,
): Date {
  // Slutten av dagen i norsk tid (CET i november), så fristen ikke står som
  // forfalt allerede om morgenen 1. november.
  const november = (year: number) =>
    new Date(Date.UTC(year, 10, 1, 22, 59, 59));
  let year = startYear;
  while (lastSessionEndsAt && november(year) < lastSessionEndsAt) year += 1;
  return november(year);
}

/** Praksis er et løpende krav; quiz og prøver er milepæler før en samling. */
function flagKind(activityType: string): TrackRequirementInput["kind"] {
  if (activityType === "practice") return "practice";
  if (activityType === "assignment") return "deadline";
  return "milestone";
}

function requirementState(
  completed: boolean,
  submissionState: string | null,
  deadline: Date | null,
  now: Date,
): TrackState {
  // Vedtaket leses av den delte rangstigen, ikke av en kopi her: en F skal se
  // lik ut i studieløpet, i oversikten og i tidslinja.
  const outcome = submissionOutcome(completed, submissionState);
  if (outcome) return outcome;
  if (deadline && deadline.getTime() < now.getTime()) return "overdue";
  return "upcoming";
}

/**
 * Studieløpet for én student: samlinger, frister, praksis, prøver og sluttmål,
 * bygget av de samme dataene resten av flaten bruker. Ingen hardkodede datoer
 * eller antall — den fungerer for T1, T2 og T3 uansett hvor mange samlinger
 * kurset har.
 */
export async function loadStudentStudyTrack(
  client: SupabaseClient,
  learningPath: StudentLearningPathView,
  now: Date = new Date(),
): Promise<StudyTrackView> {
  const practiceIds = learningPath.activities
    .filter((activity) => activity.activityType === "practice")
    .map((activity) => activity.id);

  const [
    sessionsResult,
    attempts,
    practiceDefinitionsResult,
    enrollmentResult,
  ] = await Promise.all([
    client
      .from("course_sessions")
      .select("id,title,starts_at,ends_at,location_text")
      .eq("course_run_id", learningPath.courseRunId)
      .order("starts_at"),
    loadEnrollmentAttempts(client, [learningPath.enrollmentId]),
    // Praksisens faktiske timekrav — briefen ber om omfanget, ikke bare navnet.
    practiceIds.length > 0
      ? client
          .from("practice_definitions")
          .select("activity_id,required_minutes")
          .in("activity_id", practiceIds)
      : Promise.resolve({ data: [], error: null }),
    // Sluttmålet leser den faktiske fullføringsporten: enrollments.status
    // settes til «completed» kun av private.try_complete_enrollment, som
    // også vurderer oppmøteterskel og sluttkrav. Å summere aktiviteter her
    // ville duplisert (og forenklet bort) de reglene.
    client
      .from("enrollments")
      .select("status")
      .eq("id", learningPath.enrollmentId)
      .maybeSingle(),
  ]);

  for (const result of [
    sessionsResult,
    practiceDefinitionsResult,
    enrollmentResult,
  ]) {
    if (result.error) {
      throw new Error(`STUDY_TRACK_QUERY_FAILED:${result.error.message}`);
    }
  }

  const attemptFor = (activityId: string) =>
    attempts.find(learningPath.enrollmentId, activityId);
  // Praksisen er et løpende krav uten egen dato i studieløpet.
  const deadlineByActivity = new Map<string, string>();
  for (const activity of learningPath.activities) {
    const attempt = attemptFor(activity.id);
    if (activity.activityType === "assignment" && attempt) {
      deadlineByActivity.set(activity.id, attempt.deadline);
    }
  }

  const submissionStateByActivity = new Map<string, string>(
    learningPath.activities
      .filter((activity) => activity.submissionState !== null)
      .map((activity) => [activity.id, activity.submissionState as string]),
  );

  // Gjenbruker filtreringen og lenkemålene fra løpsoversikten, så et krav
  // aldri finnes to steder med ulik lenke.
  const requirementInputs = buildRequirementInputs(
    // Kontrollspørsmål til et pensumtema er en del av pensumet, ikke et eget
    // arbeidskrav. I løpsoversikten ville de druknet fristene.
    learningPath.activities
      .filter((activity) => !activity.pensumActivityId)
      .map((activity) => ({
        id: activity.id,
        title: activity.title,
        activityType: activity.activityType,
        completionMode: activity.completionMode,
        required: activity.required,
        completed: activity.completed,
        accessState: activity.access.state,
      })),
    deadlineByActivity,
    submissionStateByActivity,
    learningPath.courseRunId,
  );

  const requiredHoursByActivity = new Map(
    (
      (practiceDefinitionsResult.data ?? []) as {
        activity_id: string;
        required_minutes: number;
      }[]
    ).map((row) => [row.activity_id, Math.round(row.required_minutes / 60)]),
  );

  const activityById = new Map(
    learningPath.activities.map((activity) => [activity.id, activity]),
  );

  const requirements: TrackRequirementInput[] = requirementInputs.map(
    (input) => {
      const activity = activityById.get(input.activityId);
      return {
        id: input.activityId,
        title: input.title,
        kind: flagKind(activity?.activityType ?? "assignment"),
        detail: requiredHoursByActivity.has(input.activityId)
          ? `${requiredHoursByActivity.get(input.activityId)} timer`
          : null,
        date: input.deadline,
        href: input.href as string,
        state: requirementState(
          input.completed,
          submissionStateByActivity.get(input.activityId) ?? null,
          input.deadline,
          now,
        ),
      };
    },
  );

  // Sivert 17.12.2026: «Fullført læringsløp» som egen frist i studieløpet.
  // Hake når alle obligatoriske steg i læringsløpet er fullført.
  if (learningPath.totalRequiredCount > 0) {
    const pathDone =
      learningPath.completedRequiredCount >= learningPath.totalRequiredCount;
    // Praksisen avslutter læringsløpet, så fristen er den samme.
    const practiceAttempt = practiceIds.map(attemptFor).find(Boolean) ?? null;
    const lastSession = ((sessionsResult.data ?? []) as SessionRow[]).at(-1);
    const deadline = practiceAttempt
      ? new Date(practiceAttempt.deadline)
      : learningPathDeadline(
          learningPath.startYear,
          lastSession ? new Date(lastSession.ends_at) : null,
        );
    requirements.push({
      id: `learning-path-${learningPath.id}`,
      title: "Fullført læringsløp",
      kind: "completion",
      detail: `${learningPath.completedRequiredCount} av ${learningPath.totalRequiredCount} steg`,
      date: deadline,
      href: withCourseScope("/student/studieplan", learningPath.courseRunId),
      state: pathDone
        ? "done"
        : deadline.getTime() < now.getTime()
          ? "overdue"
          : "upcoming",
    });
  }

  const enrollmentStatus =
    (enrollmentResult.data as { status?: string } | null)?.status ?? null;

  return buildStudyTrack({
    sessions: ((sessionsResult.data ?? []) as SessionRow[]).map((session) => ({
      id: session.id,
      title: session.title,
      startsAt: new Date(session.starts_at),
      endsAt: new Date(session.ends_at),
      locationText: session.location_text,
    })),
    requirements,
    now,
    completed: enrollmentStatus === "completed",
    // Før målet er nådd, er «Fullført kurs» lista over hva som gjenstår.
    goalHref:
      enrollmentStatus === "completed"
        ? "/student/certificates"
        : withCourseScope("/student/studieplan", learningPath.courseRunId),
  });
}
