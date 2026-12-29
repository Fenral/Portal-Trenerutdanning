import { notFound } from "next/navigation";

import { requireTeacherRunScope } from "@/features/access/teacher-course";
import { withTeacherScope } from "@/features/access/teacher-scope";
import { SubmissionView } from "@/features/assessment/assignments/SubmissionView";
import { loadTeacherAssignment } from "@/features/assessment/assignments/teacher-data";
import { pageTitle } from "@/lib/brand";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const metadata = {
  title: pageTitle("Innlevering"),
};

export const dynamic = "force-dynamic";

type PageProps = Readonly<{
  params: Promise<{ submissionId: string }>;
  searchParams: Promise<Record<string, string | undefined>>;
}>;

/** Kurslæreren leser det som er levert. Administrator vurderer. */
export default async function TeacherAssignmentPage({
  params,
  searchParams,
}: PageProps) {
  const [{ submissionId }, query] = await Promise.all([params, searchParams]);
  const client = await createSupabaseServerClient();
  const assignment = await loadTeacherAssignment(client, submissionId);
  if (!assignment) notFound();
  await requireTeacherRunScope(
    client,
    `/teacher/assignments/${submissionId}`,
    query,
    assignment.courseRunId,
  );
  const participantHref = withTeacherScope(
    `/teacher/participants/${assignment.enrollmentId}`,
    assignment.courseRunId,
  );

  return (
    <SubmissionView
      assignment={assignment}
      backHref={participantHref}
      backLabel={assignment.studentName}
      participantHref={participantHref}
    />
  );
}
