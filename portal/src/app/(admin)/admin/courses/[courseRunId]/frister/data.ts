import type { SupabaseClient } from "@supabase/supabase-js";

import {
  loadEnrollmentAttempts,
  type ActivityAttempt,
} from "@/features/assessment/attempts";
import { osloIsoDate } from "@/features/courses/my-courses";

export type DeadlineRow = Readonly<{
  activityId: string;
  title: string;
  /** YYYY-MM-DD for forsøk 1, 2 og 3. */
  dates: readonly string[];
}>;

export type DeadlineParticipant = Readonly<{
  enrollmentId: string;
  name: string;
  /** Kravene der alle tre forsøkene er brukt. */
  exhausted: readonly string[];
}>;

export type CourseDeadlines = Readonly<{
  rows: readonly DeadlineRow[];
  participants: readonly DeadlineParticipant[];
  /** Fristene som gjelder for én deltaker, med egne datoer der det finnes. */
  rowsFor: (enrollmentId: string) => readonly DeadlineRow[];
}>;

type ActivityRow = Readonly<{
  id: string;
  title: string;
  activity_type: string;
  sort_order: number;
  modules: Readonly<{ sort_order: number }> | null;
}>;

const day = (timestamp: string) => osloIsoDate(new Date(timestamp));

export async function loadCourseDeadlines(
  admin: SupabaseClient,
  courseRunId: string,
): Promise<CourseDeadlines> {
  const [activitiesResult, enrollmentsResult] = await Promise.all([
    admin
      .from("activities")
      .select(
        "id,title,activity_type,sort_order,modules(sort_order),learning_paths!inner(course_run_id)",
      )
      .eq("learning_paths.course_run_id", courseRunId)
      .in("activity_type", ["assignment", "practice"]),
    admin
      .from("enrollments")
      .select("id,profiles!enrollments_profile_id_fkey(display_name)")
      .eq("course_run_id", courseRunId)
      .eq("status", "active"),
  ]);
  if (activitiesResult.error) throw new Error(activitiesResult.error.message);
  if (enrollmentsResult.error) throw new Error(enrollmentsResult.error.message);

  // Praksisen først, så eksamenene i læringsløpets rekkefølge.
  const activities = (
    (activitiesResult.data ?? []) as unknown as ActivityRow[]
  ).toSorted(
    (a, b) =>
      Number(b.activity_type === "practice") -
        Number(a.activity_type === "practice") ||
      (a.modules?.sort_order ?? 0) - (b.modules?.sort_order ?? 0) ||
      a.sort_order - b.sort_order,
  );
  const activityIds = activities.map((activity) => activity.id);
  const enrollments = (enrollmentsResult.data ?? []) as unknown as Readonly<{
    id: string;
    profiles: Readonly<{ display_name: string }> | null;
  }>[];

  const [assignments, practices, attempts] = await Promise.all([
    admin
      .from("assignment_definitions")
      .select("activity_id,default_deadline,second_deadline,third_deadline")
      .in("activity_id", activityIds),
    admin
      .from("practice_definitions")
      .select("activity_id,deadline_on,next_review_on,third_deadline_on")
      .in("activity_id", activityIds),
    loadEnrollmentAttempts(
      admin,
      enrollments.map((enrollment) => enrollment.id),
    ),
  ]);
  if (assignments.error) throw new Error(assignments.error.message);
  if (practices.error) throw new Error(practices.error.message);

  const datesByActivity = new Map<string, readonly string[]>([
    ...(assignments.data ?? []).map((row): [string, string[]] => [
      row.activity_id,
      [row.default_deadline, row.second_deadline, row.third_deadline].map(day),
    ]),
    ...(practices.data ?? []).map((row): [string, string[]] => [
      row.activity_id,
      [row.deadline_on, row.next_review_on, row.third_deadline_on].map(
        (date) => date ?? "",
      ),
    ]),
  ]);
  const rows = activities.flatMap((activity) => {
    const dates = datesByActivity.get(activity.id);
    return dates
      ? [{ activityId: activity.id, title: activity.title, dates }]
      : [];
  });
  const titleById = new Map(rows.map((row) => [row.activityId, row.title]));

  const exhaustedBy = Map.groupBy(
    attempts.all.filter((attempt) => attempt.exhausted),
    (attempt: ActivityAttempt) => attempt.enrollmentId,
  );
  return {
    rows,
    participants: enrollments
      .map((enrollment) => ({
        enrollmentId: enrollment.id,
        name: enrollment.profiles?.display_name ?? "Ukjent deltaker",
        exhausted: (exhaustedBy.get(enrollment.id) ?? []).flatMap(
          (attempt) => titleById.get(attempt.activityId) ?? [],
        ),
      }))
      .toSorted((a, b) => a.name.localeCompare(b.name, "nb")),
    rowsFor: (enrollmentId) =>
      rows.map((row) => ({
        ...row,
        dates:
          attempts.find(enrollmentId, row.activityId)?.deadlines.map(day) ??
          row.dates,
      })),
  };
}
