import { redirect } from "next/navigation";

import type { DiplomaCardData } from "@/features/completion/DiplomaCard";
import {
  type CertificateRecord,
  ensureDiplomaStored,
} from "@/features/completion/diploma-storage";
import { CourseNotPublished } from "@/features/courses/MyCourses";
import { countActiveEnrollments } from "@/features/courses/my-courses-data";
import {
  MY_COURSES_PATH,
  studentHomeRedirect,
} from "@/features/courses/my-courses";
import { loadStudentIdentity } from "@/features/content/student-data";
import { LearningOverview } from "@/features/learning/LearningOverview";
import { loadCourseSchedule } from "@/features/learning/course-timeline-data";
import { loadStudentStudyTrack } from "@/features/learning/study-track-data";
import { loadStudentLearningPath } from "@/features/learning/student-learning-data";
import { StudentHomeUpdates } from "@/features/notifications/StudentHomeUpdates";
import { loadStudentNotifications } from "@/features/notifications/student-notifications";
import { loadStudentPace } from "@/features/pace/student-pace";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";

import { pageTitle } from "@/lib/brand";

export const metadata = {
  title: pageTitle("Min læring"),
};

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

export default async function StudentPage() {
  const client = await createSupabaseServerClient();
  const identity = await loadStudentIdentity(client);
  if (!identity.profileId) redirect(MY_COURSES_PATH);

  // Nøyaktig ett aktivt kurs: hjem viser kurset som før. Ellers eier
  // kursvelgeren både valget (flere kurs) og forklaringen (ingen kurs).
  // Kursvelgeren omdirigerer aldri tilbake hit, så løkke er utelukket.
  const target = studentHomeRedirect(
    await countActiveEnrollments(client, identity.profileId),
  );
  if (target) redirect(target);

  const learningPath = await loadStudentLearningPath(client);

  if (learningPath) {
    const [schedule, diploma, track, pace] = await Promise.all([
      loadCourseSchedule(client, learningPath),
      loadDiploma(client, learningPath.courseRunId),
      loadStudentStudyTrack(client, learningPath),
      loadStudentPace(learningPath),
    ]);
    const notifications = await loadStudentNotifications(client, {
      learningPath,
      viewerProfileId: identity.profileId,
    });

    return (
      <LearningOverview
        diploma={diploma}
        learningPath={learningPath}
        schedule={schedule}
        track={track}
        updates={
          <StudentHomeUpdates notifications={notifications} pace={pace} />
        }
      />
    );
  }

  // Samme forklaring som når studenten har flere kurs: kursnavn, kontaktvei og
  // vei tilbake. To studenter på samme upubliserte kull skal ikke få ulik
  // informasjon fordi den ene tilfeldigvis er påmeldt et kurs til.
  return <CourseNotPublished courseTitle={identity.courseTitle} />;
}
