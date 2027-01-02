import Link from "next/link";

import { BackIcon } from "@/features/learning/icons";
import { notFound } from "next/navigation";

import { isAdministrator } from "@/features/access/require-administrator";
import { AnnouncementEditor } from "@/features/announcements/AnnouncementEditor";
import { loadCourseAnnouncements } from "@/features/announcements/data";
import { pageTitle } from "@/lib/brand";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";

import styles from "../page.module.css";

export const dynamic = "force-dynamic";

export const metadata = {
  title: pageTitle("Tavle"),
};

type PageProps = Readonly<{
  params: Promise<{ courseRunId: string }>;
  searchParams: Promise<{ notice?: string }>;
}>;

/** Administratorens tavle for ett kurs. Skriving går via RLS som innlogget. */
export default async function AdminCourseBoardPage({
  params,
  searchParams,
}: PageProps) {
  const [{ courseRunId }, query, client] = await Promise.all([
    params,
    searchParams,
    createSupabaseServerClient(),
  ]);
  const {
    data: { user },
  } = await client.auth.getUser();
  const admin = createSupabaseAdminClient();
  if (!user || !(await isAdministrator(user.id, admin))) notFound();

  const course = await admin
    .from("course_runs")
    .select("id,title")
    .eq("id", courseRunId)
    .maybeSingle();
  if (course.error || !course.data) notFound();

  return (
    <main className={styles.page} id="main-content" tabIndex={-1}>
      <Link className={styles.backLink} href={`/admin/courses/${courseRunId}`}>
        <BackIcon />
        {course.data.title}
      </Link>
      <header className={styles.hero}>
        <div>
          <h1>Tavle</h1>
        </div>
        <Link
          className="ds-button"
          data-variant="secondary"
          href={`/admin/beskjed?kurs=${courseRunId}`}
        >
          Flere kurs
        </Link>
      </header>
      <AnnouncementEditor
        announcements={await loadCourseAnnouncements(client, courseRunId)}
        courseRunId={courseRunId}
        notice={query.notice}
        returnPath={`/admin/courses/${courseRunId}/tavle`}
        roleLabel="admin"
      />
    </main>
  );
}
