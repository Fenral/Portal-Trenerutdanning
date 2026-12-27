import type { SupabaseClient } from "@supabase/supabase-js";

import { submissionOutcome } from "@/features/learning/submission-state";

import { buildMyCourses, type MyCourseCard } from "./my-courses";

/** Påmeldinger som ikke gir tilgang, men som forklarer hvorfor lista er tom. */
export type PendingCourse = Readonly<{
  courseRunId: string;
  title: string;
  status: "invited" | "withdrawn";
  statusReason: string | null;
}>;

export type MyCoursesView = Readonly<{
  cards: readonly MyCourseCard[];
  pending: readonly PendingCourse[];
}>;

function assertNoQueryError(error: { message: string } | null): void {
  if (error) throw new Error(`MY_COURSES_QUERY_FAILED:${error.message}`);
}

type EnrollmentRow = Readonly<{
  id: string;
  course_run_id: string;
  status: "active" | "completed" | "invited" | "withdrawn";
  status_reason: string | null;
}>;

/**
 * Antall aktive kurs for innlogget student. Brukes av studenthjem for å
 * avgjøre om siden skal vise kurset (nøyaktig ett) eller sende til
 * kursvelgeren. Egen, billig telling — hjemsiden trenger ikke hele lista.
 */
export async function countActiveEnrollments(
  client: SupabaseClient,
  profileId: string,
): Promise<number> {
  const { count, error } = await client
    .from("enrollments")
    .select("id", { count: "exact", head: true })
    .eq("profile_id", profileId)
    .eq("status", "active");
  assertNoQueryError(error);

  return count ?? 0;
}

/**
 * Kursene innlogget student er tatt opp på.
 *
 * `profile_id`-filteret er ikke overflødig: `enrollments`-policyen gir SELECT
 * også til administratorer og til kursstab på kjøringen. Uten filteret fikk en
 * kurslærer som selv tar et kurs ett «Mine kurs»-kort per DELTAKER på hvert
 * kull hun underviser — med andres progresjon og diplomnummer.
 */
export async function loadMyCourses(
  client: SupabaseClient,
  profileId: string,
  now: Date = new Date(),
): Promise<MyCoursesView> {
  const enrollmentResult = await client
    .from("enrollments")
    .select("id,course_run_id,status,status_reason")
    .eq("profile_id", profileId)
    .in("status", ["active", "completed", "invited", "withdrawn"])
    // Den gamle plassen til en flyttet deltaker er bare til for kursstaben.
    .is("moved_to_course_run_id", null);
  assertNoQueryError(enrollmentResult.error);

  const allRows = (enrollmentResult.data ?? []) as EnrollmentRow[];
  const enrollmentRows = allRows.filter(
    (row): row is EnrollmentRow & { status: "active" | "completed" } =>
      row.status === "active" || row.status === "completed",
  );
  const pendingRows = allRows.filter(
    (row) => row.status === "invited" || row.status === "withdrawn",
  );

  const enrollmentIds = enrollmentRows.map((row) => row.id);
  const runIds = [...new Set(allRows.map((row) => row.course_run_id))];
  if (runIds.length === 0) return { cards: [], pending: [] };

  const [
    runsResult,
    progressResult,
    sessionsResult,
    pathsResult,
    overridesResult,
    completionsResult,
    certificatesResult,
  ] = await Promise.all([
    client
      .from("course_runs")
      .select("id,title,template_id,location_name,starts_on,ends_on")
      .in("id", runIds),
    client
      .from("enrollment_progress")
      .select(
        "enrollment_id,learning_path_id,percentage,completed_required_count,total_required_count",
      )
      .in("enrollment_id", enrollmentIds),
    client
      .from("course_sessions")
      .select("course_run_id,title,starts_at,ends_at")
      .in("course_run_id", runIds)
      .gte("ends_at", now.toISOString())
      .order("starts_at"),
    client
      .from("learning_paths")
      .select("id,course_run_id")
      .in("course_run_id", runIds)
      .eq("status", "published"),
    client
      .from("assignment_deadline_overrides")
      .select("activity_id,deadline,created_at")
      .in("enrollment_id", enrollmentIds)
      .order("created_at", { ascending: false }),
    client
      .from("activity_completions")
      .select("activity_id")
      .in("enrollment_id", enrollmentIds),
    client
      .from("certificates")
      .select("enrollment_id,certificate_number,completed_on")
      .in("enrollment_id", enrollmentIds),
  ]);

  for (const result of [
    runsResult,
    progressResult,
    sessionsResult,
    pathsResult,
    overridesResult,
    completionsResult,
    certificatesResult,
  ]) {
    assertNoQueryError(result.error);
  }

  const runByIdTemplate = (runsResult.data ?? []) as Readonly<{
    id: string;
    title: string;
    template_id: string;
    location_name: string | null;
    starts_on: string;
    ends_on: string;
  }>[];

  const pathRows = (pathsResult.data ?? []) as Readonly<{
    id: string;
    course_run_id: string;
  }>[];
  const templateIds = [
    ...new Set(runByIdTemplate.map((run) => run.template_id)),
  ];

  const [templatesResult, activitiesResult] = await Promise.all([
    templateIds.length > 0
      ? client.from("course_templates").select("id,level").in("id", templateIds)
      : Promise.resolve({ data: [], error: null }),
    pathRows.length > 0
      ? client
          .from("activities")
          .select("id,learning_path_id,title")
          .in(
            "learning_path_id",
            pathRows.map((path) => path.id),
          )
          .eq("activity_type", "assignment")
      : Promise.resolve({ data: [], error: null }),
  ]);
  assertNoQueryError(templatesResult.error);
  assertNoQueryError(activitiesResult.error);

  const activityRows = (activitiesResult.data ?? []) as Readonly<{
    id: string;
    learning_path_id: string;
    title: string;
  }>[];

  const [definitionsResult, submissionsResult] =
    activityRows.length > 0
      ? await Promise.all([
          client
            .from("assignment_definitions")
            .select("activity_id,default_deadline")
            .in(
              "activity_id",
              activityRows.map((activity) => activity.id),
            ),
          client
            .from("assignment_submissions")
            .select("activity_id,status")
            .in("enrollment_id", enrollmentIds)
            .in(
              "activity_id",
              activityRows.map((activity) => activity.id),
            ),
        ])
      : [
          { data: [], error: null },
          { data: [], error: null },
        ];
  assertNoQueryError(definitionsResult.error);
  assertNoQueryError(submissionsResult.error);

  const submissionStateByActivity = new Map(
    (
      (submissionsResult.data ?? []) as Readonly<{
        activity_id: string;
        status: string;
      }>[]
    ).map((row) => [row.activity_id, row.status]),
  );

  // Nyeste overstyring per aktivitet vinner — samme regel som tidslinja.
  const overrideByActivity = new Map<string, string>();
  for (const override of (overridesResult.data ?? []) as Readonly<{
    activity_id: string;
    deadline: string;
  }>[]) {
    if (!overrideByActivity.has(override.activity_id)) {
      overrideByActivity.set(override.activity_id, override.deadline);
    }
  }

  const completedActivityIds = new Set(
    ((completionsResult.data ?? []) as Readonly<{ activity_id: string }>[]).map(
      (row) => row.activity_id,
    ),
  );
  const courseRunByPath = new Map(
    pathRows.map((path) => [path.id, path.course_run_id]),
  );
  const activityById = new Map(
    activityRows.map((activity) => [activity.id, activity]),
  );

  const deadlines = (
    (definitionsResult.data ?? []) as Readonly<{
      activity_id: string;
      default_deadline: string;
    }>[]
  ).flatMap((definition) => {
    // Samme rangstige som læringsoversikten og studieløpet: innsendt arbeid
    // ligger hos læreren, og en F kan ikke leveres på nytt før den gjenåpnes.
    // Uten dette meldte kurskortet «Frist forfalt» på arbeid studenten
    // allerede hadde levert — samtidig som startsiden sa «Til vurdering».
    const outcome = submissionOutcome(
      completedActivityIds.has(definition.activity_id),
      submissionStateByActivity.get(definition.activity_id),
    );
    if (outcome !== null && outcome !== "revision_required") return [];
    const activity = activityById.get(definition.activity_id);
    const courseRunId = activity
      ? courseRunByPath.get(activity.learning_path_id)
      : undefined;
    if (!activity || !courseRunId) return [];

    return [
      {
        courseRunId,
        title: activity.title,
        deadline:
          overrideByActivity.get(definition.activity_id) ??
          definition.default_deadline,
      },
    ];
  });

  const cards = buildMyCourses(
    {
      enrollments: enrollmentRows.map((row) => ({
        id: row.id,
        courseRunId: row.course_run_id,
        status: row.status,
      })),
      runs: runByIdTemplate.map((run) => ({
        id: run.id,
        title: run.title,
        templateId: run.template_id,
        locationName: run.location_name,
        startsOn: run.starts_on,
        endsOn: run.ends_on,
      })),
      templates: (templatesResult.data ?? []) as Readonly<{
        id: string;
        level: number;
      }>[],
      progress: (
        (progressResult.data ?? []) as Readonly<{
          enrollment_id: string;
          learning_path_id: string;
          percentage: number;
          completed_required_count: number;
          total_required_count: number;
        }>[]
      )
        // Et arkivert løp kan ha etterlatt en gammel progresjonsrad på samme
        // påmelding; kortet skal vise det publiserte løpet.
        .filter((row) => courseRunByPath.has(row.learning_path_id))
        .map((row) => ({
          enrollmentId: row.enrollment_id,
          percentage: row.percentage,
          completedRequiredCount: row.completed_required_count,
          totalRequiredCount: row.total_required_count,
        })),
      sessions: (
        (sessionsResult.data ?? []) as Readonly<{
          course_run_id: string;
          title: string;
          starts_at: string;
          ends_at: string;
        }>[]
      ).map((row) => ({
        courseRunId: row.course_run_id,
        title: row.title,
        startsAt: row.starts_at,
        endsAt: row.ends_at,
      })),
      deadlines,
      certificates: (
        (certificatesResult.data ?? []) as Readonly<{
          enrollment_id: string;
          certificate_number: string;
          completed_on: string;
        }>[]
      ).map((row) => ({
        enrollmentId: row.enrollment_id,
        certificateNumber: row.certificate_number,
        completedOn: row.completed_on,
      })),
    },
    now,
  );

  const titleByRun = new Map(runByIdTemplate.map((run) => [run.id, run.title]));

  return {
    cards,
    pending: pendingRows.map((row) => ({
      courseRunId: row.course_run_id,
      title: titleByRun.get(row.course_run_id) ?? "Kurset ditt",
      status: row.status as "invited" | "withdrawn",
      statusReason: row.status_reason,
    })),
  };
}
