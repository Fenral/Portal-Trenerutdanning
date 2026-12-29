import Link from "next/link";
import { notFound } from "next/navigation";

import { isAdministrator } from "@/features/access/require-administrator";
import { BackIcon } from "@/features/learning/icons";
import { loadPracticeRoster } from "@/features/practice/plan-data";
import { PracticeRoster } from "@/features/practice/PracticeRoster";
import { pageTitle } from "@/lib/brand";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";

import courseStyles from "../page.module.css";

export const dynamic = "force-dynamic";

export const metadata = {
  title: pageTitle("Praksis"),
};

/** Hvor praksisen står for hver deltaker, og hvem mentoren er. */
export default async function AdminPracticePage({
  params,
}: Readonly<{ params: Promise<{ courseRunId: string }> }>) {
  const [{ courseRunId }, client] = await Promise.all([
    params,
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

  const roster = await loadPracticeRoster(client, courseRunId);

  return (
    <main className={courseStyles.page} id="main-content" tabIndex={-1}>
      <Link
        className={courseStyles.backLink}
        href={`/admin/courses/${courseRunId}`}
      >
        <BackIcon />
        {course.data.title}
      </Link>
      <header className={courseStyles.hero}>
        <h1>Praksis</h1>
      </header>
      {roster.length > 0 ? (
        <PracticeRoster
          hrefFor={(item) =>
            `/admin/courses/${courseRunId}/praksis/${item.enrollmentId}`
          }
          items={roster}
        />
      ) : (
        <p>Ingen praksis på dette kurset.</p>
      )}
    </main>
  );
}
