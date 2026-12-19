import { notFound } from "next/navigation";

import { resolveTeacherCourseScope } from "@/features/access/teacher-course";
import { TeacherCourses } from "@/features/courses/TeacherCourses";
import { buildTeacherCourses } from "@/features/courses/teacher-courses";
import { pageTitle } from "@/lib/brand";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const metadata = {
  title: pageTitle("Mine kurs"),
};

export const dynamic = "force-dynamic";

function assertNoQueryError(error: { message: string } | null): void {
  if (error) throw new Error(`TEACHER_COURSES_QUERY_FAILED:${error.message}`);
}

export default async function TeacherCoursesPage({
  searchParams,
}: Readonly<{
  searchParams: Promise<Record<string, string | undefined>>;
}>) {
  const client = await createSupabaseServerClient();
  const query = await searchParams;
  // Kurset som vises nå: ?kurs= (fra menyen), ellers standardkurset.
  const access = await resolveTeacherCourseScope(client, query.kurs);

  if (!access.isTeacher) notFound();

  const runIds = access.runs.map((run) => run.id);
  const templateIds = [...new Set(access.runs.map((run) => run.templateId))];
  const now = new Date();

  const [templatesResult, sessionsResult] = await Promise.all([
    templateIds.length > 0
      ? client.from("course_templates").select("id,level").in("id", templateIds)
      : Promise.resolve({ data: [], error: null }),
    runIds.length > 0
      ? client
          .from("course_sessions")
          .select("course_run_id,title,starts_at,ends_at")
          .in("course_run_id", runIds)
          .gte("ends_at", now.toISOString())
          .order("starts_at")
      : Promise.resolve({ data: [], error: null }),
  ]);
  assertNoQueryError(templatesResult.error);
  assertNoQueryError(sessionsResult.error);

  const cards = buildTeacherCourses(
    {
      runs: access.runs,
      templates: (templatesResult.data ?? []) as Readonly<{
        id: string;
        level: number;
      }>[],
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
      selectedRunId: access.run?.id ?? null,
    },
    now,
  );

  return <TeacherCourses cards={cards} />;
}
