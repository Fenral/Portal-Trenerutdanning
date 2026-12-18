import { notFound } from "next/navigation";

import { CourseNotPublished } from "@/features/courses/MyCourses";
import { LearningOverview } from "@/features/learning/LearningOverview";
import { loadCourseSchedule } from "@/features/learning/course-timeline-data";
import { loadStudentLearningPath } from "@/features/learning/student-learning-data";
import {
  buildStudyPlanView,
  loadAttendanceTotal,
} from "@/features/studieplan/requirements";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { pageTitle } from "@/lib/brand";

export const metadata = {
  title: pageTitle("Mitt pensum"),
};

export const dynamic = "force-dynamic";

type PageProps = Readonly<{
  params: Promise<{ courseRunId: string }>;
}>;

export default async function StudentCoursePage({ params }: PageProps) {
  const { courseRunId } = await params;
  const client = await createSupabaseServerClient();
  const learningPath = await loadStudentLearningPath(client, courseRunId);

  if (!learningPath) {
    // Skill «ikke mitt kurs» fra «mitt kurs, ikke publisert ennå». Uten
    // skillet lander «Fortsett» fra kursvelgeren på 404 for et kull som bare
    // venter på redaktøren.
    //
    // `enrollments`-policyen gir SELECT også til kursstab og administratorer,
    // så uten profilfilteret får en admin flere rader og maybeSingle() kaster.
    const profileResult = await client.rpc("current_profile");
    if (profileResult.error) throw new Error(profileResult.error.message);
    const profileId = (
      (profileResult.data ?? []) as ReadonlyArray<{ profile_id: string }>
    )[0]?.profile_id;
    if (!profileId) notFound();

    const [enrollment, course] = await Promise.all([
      client
        .from("enrollments")
        .select("id")
        .eq("course_run_id", courseRunId)
        .eq("profile_id", profileId)
        .in("status", ["active", "completed"])
        .limit(1)
        .maybeSingle(),
      client
        .from("course_runs")
        .select("title")
        .eq("id", courseRunId)
        .maybeSingle(),
    ]);
    if (enrollment.error) throw new Error(enrollment.error.message);
    if (course.error) throw new Error(course.error.message);
    if (!enrollment.data) notFound();

    return (
      <CourseNotPublished courseTitle={course.data?.title ?? "Kurset ditt"} />
    );
  }

  // Studieløpet har sin egen side i menyen; læringsløpet viser bare temaene.
  const [schedule, attendance] = await Promise.all([
    loadCourseSchedule(client, learningPath),
    loadAttendanceTotal(client, learningPath.courseRunId),
  ]);
  const studyPlan = buildStudyPlanView(learningPath, attendance);

  return (
    <LearningOverview
      learningPath={learningPath}
      requirements={studyPlan?.gates ?? null}
      schedule={schedule}
    />
  );
}
