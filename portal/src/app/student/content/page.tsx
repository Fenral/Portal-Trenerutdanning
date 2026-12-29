import { redirect } from "next/navigation";

import { requireCourseScope } from "@/features/courses/course-scope";
import { MY_COURSES_PATH } from "@/features/courses/my-courses";
import { loadStudentLearningPath } from "@/features/learning/student-learning-data";
import { pageTitle } from "@/lib/brand";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const metadata = {
  title: pageTitle("Pensumet"),
};

/** Pensum uten valgt kurs i adressen: rett til pensum i studentens kurs. */
export default async function StudentContentPage({
  searchParams,
}: Readonly<{
  searchParams: Promise<Record<string, string | undefined>>;
}>) {
  const [client, query] = await Promise.all([
    createSupabaseServerClient(),
    searchParams,
  ]);
  const learningPath = await loadStudentLearningPath(
    client,
    await requireCourseScope(client, "/student/content", query),
  );
  redirect(
    learningPath
      ? `${MY_COURSES_PATH}/${learningPath.courseRunId}`
      : MY_COURSES_PATH,
  );
}
