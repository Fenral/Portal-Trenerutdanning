import { notFound } from "next/navigation";

import { resolveTeacherCourseAccess } from "@/features/access/teacher-course";
import { AnnouncementEditor } from "@/features/announcements/AnnouncementEditor";
import { loadCourseAnnouncements } from "@/features/announcements/data";
import { pageTitle } from "@/lib/brand";
import { createSupabaseServerClient } from "@/lib/supabase/server";

import styles from "../teacher.module.css";

export const dynamic = "force-dynamic";

export const metadata = {
  title: pageTitle("Tavle"),
};

type PageProps = Readonly<{
  searchParams: Promise<{ notice?: string }>;
}>;

/** Kurslærerens tavle for kurset som er valgt i «Mine kurs». */
export default async function TeacherBoardPage({ searchParams }: PageProps) {
  const client = await createSupabaseServerClient();
  const [access, query] = await Promise.all([
    resolveTeacherCourseAccess(client),
    searchParams,
  ]);
  if (!access.isTeacher) notFound();
  const run = access.run;

  return (
    <main className={styles.page} id="main-content" tabIndex={-1}>
      <header className={styles.detailHero}>
        <div>
          <h1>Tavle</h1>
          <p>
            Beskjeder til alle deltakerne på {run?.title ?? "kurset"}. De vises
            på Hjem. Svar fra deltakerne kommer i Meldinger.
          </p>
        </div>
      </header>
      {run ? (
        <AnnouncementEditor
          announcements={await loadCourseAnnouncements(client, run.id)}
          courseRunId={run.id}
          notice={query.notice}
          returnPath="/teacher/tavle"
          roleLabel="teacher"
        />
      ) : (
        <p>Velg et kurs under «Mine kurs» først.</p>
      )}
    </main>
  );
}
