import { notFound } from "next/navigation";

import { CourseNotPublished } from "@/features/courses/MyCourses";
import { LearningOverview } from "@/features/learning/LearningOverview";
import { loadCourseSchedule } from "@/features/learning/course-timeline-data";
import { loadStudentStudyTrack } from "@/features/learning/study-track-data";
import { loadStudentLearningPath } from "@/features/learning/student-learning-data";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { pageTitle } from "@/lib/brand";

export const metadata = {
  title: pageTitle("Læringsløpet mitt"),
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
    const [enrollment, course] = await Promise.all([
      client
        .from("enrollments")
        .select("id")
        .eq("course_run_id", courseRunId)
        .in("status", ["active", "completed"])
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

  const [schedule, track] = await Promise.all([
    loadCourseSchedule(client, learningPath),
    loadStudentStudyTrack(client, learningPath),
  ]);

  return (
    <LearningOverview
      learningPath={learningPath}
      schedule={schedule}
      track={track}
    />
  );
}
