import { requireTeacherCourseScope } from "@/features/access/teacher-course";
import { withTeacherScope } from "@/features/access/teacher-scope";
import { ExamTable } from "@/features/exams/ExamTable";
import { loadExamOverview } from "@/features/exams/teacher-exams";
import { pageTitle } from "@/lib/brand";
import { createSupabaseServerClient } from "@/lib/supabase/server";

import teacherStyles from "../teacher.module.css";

export const metadata = {
  title: pageTitle("Eksamen"),
};

export const dynamic = "force-dynamic";

type PageProps = Readonly<{
  searchParams: Promise<Record<string, string | undefined>>;
}>;

/**
 * Kurslæreren ser hvem som har bestått. Vurdering, resultat og nye frister
 * styres av administrator (Sivert 29.12.2026).
 */
export default async function TeacherExamPage({ searchParams }: PageProps) {
  const [client, query] = await Promise.all([
    createSupabaseServerClient(),
    searchParams,
  ]);
  const access = await requireTeacherCourseScope(
    client,
    "/teacher/eksamen",
    query,
  );
  const run = access.run;

  return (
    <main className={teacherStyles.page} id="main-content" tabIndex={-1}>
      <h1>Eksamen</h1>
      {run ? (
        <ExamTable
          overview={await loadExamOverview(client, run.id)}
          participantHref={(enrollmentId) =>
            withTeacherScope(`/teacher/participants/${enrollmentId}`, run.id)
          }
          practiceHref={(row) =>
            row.practice
              ? `/teacher/practice/krav/${row.enrollmentId}/${row.practice.activityId}`
              : null
          }
          submissionHref={(submissionId) =>
            withTeacherScope(`/teacher/assignments/${submissionId}`, run.id)
          }
        />
      ) : (
        <p>Ingen kurs ennå.</p>
      )}
    </main>
  );
}
