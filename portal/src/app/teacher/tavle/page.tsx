import { notFound } from "next/navigation";

import { requireTeacherCourseScope } from "@/features/access/teacher-course";
import { withTeacherScope } from "@/features/access/teacher-scope";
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
  searchParams: Promise<Record<string, string | undefined>>;
}>;

/** Kurslærerens tavle for kurset som er valgt i kursvalget. */
export default async function TeacherBoardPage({ searchParams }: PageProps) {
  const client = await createSupabaseServerClient();
  const query = await searchParams;
  const access = await requireTeacherCourseScope(
    client,
    "/teacher/tavle",
    query,
  );
  if (!access.isTeacher) notFound();
  const run = access.run;
  const [profile, session] = await Promise.all([
    client.rpc("current_profile"),
    client.auth.getUser(),
  ]);
  const contactInfo = [
    (profile.data as ReadonlyArray<{ display_name: string }> | null)?.[0]
      ?.display_name,
    session.data.user?.email,
  ]
    .filter(Boolean)
    .join(", ");

  return (
    <main className={styles.page} id="main-content" tabIndex={-1}>
      <header className={styles.detailHero}>
        <div>
          <h1>Tavle</h1>
        </div>
      </header>
      {run ? (
        <AnnouncementEditor
          announcements={await loadCourseAnnouncements(client, run.id)}
          contactInfo={contactInfo}
          courseRunId={run.id}
          notice={query.notice}
          returnPath={withTeacherScope("/teacher/tavle", run.id)}
          roleLabel="teacher"
        />
      ) : (
        <p>Ingen kurs ennå.</p>
      )}
    </main>
  );
}
