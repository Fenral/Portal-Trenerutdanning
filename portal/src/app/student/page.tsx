import { redirect } from "next/navigation";

import { loadStudentAttendanceOverview } from "@/features/attendance/student-data";
import type { DiplomaCardData } from "@/features/completion/DiplomaCard";
import {
  type CertificateRecord,
  ensureDiplomaStored,
} from "@/features/completion/diploma-storage";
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
import { loadReminderPreference } from "@/features/notifications/reminder-preference";
import { loadStudentNotifications } from "@/features/notifications/student-notifications";
import { loadStudentPace } from "@/features/pace/student-pace";
import { buildStudyPlanView } from "@/features/studieplan/requirements";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";

import { pageTitle } from "@/lib/brand";

export const metadata = {
  title: pageTitle("Hjem"),
};

export const dynamic = "force-dynamic";

async function loadDiploma(
  client: Awaited<ReturnType<typeof createSupabaseServerClient>>,
  courseRunId: string,
): Promise<DiplomaCardData | null> {
  const certificates = await client
    .from("certificates")
    .select(
      "id,course_run_id,certificate_number,template_version,display_name,course_title,completed_on,storage_path,sha256",
    )
    .eq("course_run_id", courseRunId)
    .order("completed_on", { ascending: false })
    .limit(1);

  if (certificates.error) throw new Error(certificates.error.message);

  const certificate = (certificates.data ?? [])[0] as
    CertificateRecord | undefined;
  if (!certificate) return null;

  const stored = await ensureDiplomaStored(
    createSupabaseAdminClient(),
    certificate,
  );
  const signedUrl = await client.storage
    .from("certificates")
    .createSignedUrl(stored.path, 60 * 15, {
      download: `Diplom-${certificate.certificate_number}.pdf`,
    });
  if (signedUrl.error) throw new Error(signedUrl.error.message);

  return {
    displayName: certificate.display_name,
    courseTitle: certificate.course_title,
    completedOnLabel: new Intl.DateTimeFormat("nb-NO", {
      day: "numeric",
      month: "long",
      year: "numeric",
      timeZone: "UTC",
    }).format(new Date(`${certificate.completed_on}T12:00:00Z`)),
    certificateNumber: certificate.certificate_number,
    downloadUrl: signedUrl.data.signedUrl,
  };
}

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
      pace,
      notifications,
      announcements,
      reminders,
      attendance,
    ] = await Promise.all([
      loadDiploma(client, learningPath.courseRunId),
      loadStudentStudyTrack(client, learningPath, now),
      loadCourseSessionInfos(client, learningPath.courseRunId, now),
      loadStudentPace(learningPath),
      loadStudentNotifications(client, {
        learningPath,
        viewerProfileId: identity.profileId,
      }),
      loadCourseAnnouncements(client, learningPath.courseRunId),
      loadReminderPreference(client),
      loadStudentAttendanceOverview(
        client,
        identity.profileId,
        learningPath.courseRunId,
        now,
      ),
    ]);

    const view = buildStudentDashboard({ learningPath, track, sessions, now });

    return (
      <StudentDashboard
        board={homeBoard(announcements, now)}
        diploma={diploma}
        displayName={identity.displayName}
        learningPath={learningPath}
        notifications={notifications}
        pace={pace}
        progress={buildDiplomaProgress({
          learningPath,
          stats: view.stats,
          attendance,
          studyPlan: buildStudyPlanView(
            learningPath,
            attendance?.total ?? null,
          ),
          issued: diploma !== null,
        })}
        showReminderPrompt={reminders === null}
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
