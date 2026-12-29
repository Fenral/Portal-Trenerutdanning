import { requireTeacherCourseScope } from "@/features/access/teacher-course";
import { withTeacherScope } from "@/features/access/teacher-scope";
import { loadPracticeRoster } from "@/features/practice/plan-data";
import { PracticeRoster } from "@/features/practice/PracticeRoster";
import { pageTitle } from "@/lib/brand";
import { createSupabaseServerClient } from "@/lib/supabase/server";

import styles from "../teacher.module.css";

export const metadata = {
  title: pageTitle("Praksis"),
};

export const dynamic = "force-dynamic";

/** Kurslæreren følger praksisen. Mentoren godkjenner den. */
export default async function TeacherPracticePage({
  searchParams,
}: Readonly<{
  searchParams: Promise<Record<string, string | undefined>>;
}>) {
  const client = await createSupabaseServerClient();
  const { run } = await requireTeacherCourseScope(
    client,
    "/teacher/practice",
    await searchParams,
  );
  const roster = run ? await loadPracticeRoster(client, run.id) : [];

  return (
    <main className={styles.page} id="main-content" tabIndex={-1}>
      <h1 className={styles.title}>Praksis</h1>
      {roster.length > 0 ? (
        <PracticeRoster
          hrefFor={(item) =>
            withTeacherScope(
              `/teacher/practice/krav/${item.enrollmentId}/${item.activityId}`,
              run?.id ?? null,
            )
          }
          items={roster}
        />
      ) : (
        <p className={styles.allDone}>Ingen praksis ennå.</p>
      )}
    </main>
  );
}
