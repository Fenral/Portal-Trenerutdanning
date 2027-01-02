import { redirect } from "next/navigation";

import { loadStudentAttendanceOverview } from "@/features/attendance/student-data";
import { loadDiploma } from "@/features/completion/load-diploma";
import { CourseNotPublished } from "@/features/courses/MyCourses";
import { countActiveEnrollments } from "@/features/courses/my-courses-data";
import {
  COURSE_SCOPE_PARAM,
  MY_COURSES_PATH,
  studentHomeRedirect,
} from "@/features/courses/my-courses";
import { loadStudentIdentity } from "@/features/content/student-data";
import { homeBoard } from "@/features/announcements/announcements";
import { loadCourseAnnouncements } from "@/features/announcements/data";
import { StudentDashboard } from "@/features/home/StudentDashboard";
import { buildDiplomaProgress } from "@/features/home/diploma-progress";
import { buildStudentDashboard } from "@/features/home/student-dashboard";
import { loadCourseSessionInfos } from "@/features/learning/course-timeline-data";
import { loadStudentStudyTrack } from "@/features/learning/study-track-data";
import { loadStudentLearningPath } from "@/features/learning/student-learning-data";
import { loadStudentNotifications } from "@/features/notifications/student-notifications";
import { loadParticipantStatus } from "@/features/pace/participant-status";
import { pensumView } from "@/features/learning/pensum";
import { nextStep } from "@/features/studieplan/next-step";
import {
  buildStudyPlanView,
  loadRequirementAttempts,
} from "@/features/studieplan/requirements";
import { createSupabaseServerClient } from "@/lib/supabase/server";

import { pageTitle } from "@/lib/brand";

export const metadata = {
  title: pageTitle("Hjem"),
};

export const dynamic = "force-dynamic";

type PageProps = Readonly<{
  searchParams: Promise<Record<string, string | undefined>>;
}>;

export default async function StudentPage({ searchParams }: PageProps) {
  const [client, query] = await Promise.all([
    createSupabaseServerClient(),
    searchParams,
  ]);
  const identity = await loadStudentIdentity(client);
  if (!identity.profileId) redirect(MY_COURSES_PATH);

  // Hjem viser kurset i ?kurs=. Uten valgt kurs vises kurset direkte når det
  // bare er ett; med flere åpnes standardkurset (først i identitetens
  // rekkefølge), og studenten bytter i kursvalget øverst i menyen.
  const scopedCourseId = query[COURSE_SCOPE_PARAM];
  if (!scopedCourseId) {
    const target = studentHomeRedirect(
      await countActiveEnrollments(client, identity.profileId),
      identity.courses[0]?.id ?? null,
    );
    if (target) redirect(target);
  }

  const learningPath = await loadStudentLearningPath(client, scopedCourseId);
  // Et kurs i URL-en som ikke er studentens (eller ikke er publisert): kursets
  // egen side eier forklaringen og 404-en.
  if (!learningPath && scopedCourseId) {
    redirect(`${MY_COURSES_PATH}/${encodeURIComponent(scopedCourseId)}`);
  }

  if (learningPath) {
    const now = new Date();
    const [
      diploma,
      track,
      sessions,
      status,
      notifications,
      announcements,
      attendance,
      attempts,
    ] = await Promise.all([
      loadDiploma(client, learningPath.enrollmentId),
      loadStudentStudyTrack(client, learningPath, now),
      loadCourseSessionInfos(client, learningPath.courseRunId, now),
      loadParticipantStatus(learningPath, { now }),
      loadStudentNotifications(client, {
        learningPath,
        viewerProfileId: identity.profileId,
      }),
      loadCourseAnnouncements(client, learningPath.courseRunId),
      loadStudentAttendanceOverview(
        client,
        identity.profileId,
        learningPath.courseRunId,
        now,
      ),
      loadRequirementAttempts(client, learningPath.enrollmentId),
    ]);
    // Samme krav og samme neste steg som på Læringsløp.
    const studyPlan = buildStudyPlanView(
      learningPath,
      attendance?.total ?? null,
      attempts,
    );

    const view = buildStudentDashboard({ learningPath, track, sessions, now });

    return (
      <StudentDashboard
        board={homeBoard(announcements, now)}
        diploma={diploma}
        displayName={identity.displayName}
        learningPath={learningPath}
        notifications={notifications}
        status={status}
        step={nextStep(pensumView(learningPath), learningPath, studyPlan)}
        progress={buildDiplomaProgress({
          learningPath,
          stats: view.stats,
          attendance,
          studyPlan,
          issued: diploma !== null,
        })}
        userKey={identity.profileId}
        view={view}
      />
    );
  }

  // Samme forklaring som når studenten har flere kurs: kursnavn, kontaktvei og
  // vei tilbake. To studenter på samme upubliserte kull skal ikke få ulik
  // informasjon fordi den ene tilfeldigvis er påmeldt et kurs til.
  return <CourseNotPublished courseTitle={identity.courseTitle} />;
}
