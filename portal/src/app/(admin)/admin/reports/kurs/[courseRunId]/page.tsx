import Link from "next/link";

import { BackIcon } from "@/features/learning/icons";
import { notFound } from "next/navigation";

import { isAdministrator } from "@/features/access/require-administrator";
import { loadCoursePortfolio } from "@/features/courses/portfolio";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { pageTitle } from "@/lib/brand";
import { CourseReportPanel } from "../../CourseReportPanel";
import styles from "../../page.module.css";

export const metadata = {
  title: pageTitle("Kursrapporter"),
};

export const dynamic = "force-dynamic";

type CourseReportsPageProps = Readonly<{
  params: Promise<{ courseRunId: string }>;
}>;

export default async function CourseReportsPage({
  params,
}: CourseReportsPageProps) {
  const { courseRunId } = await params;
  const serverClient = await createSupabaseServerClient();
  const {
    data: { user },
  } = await serverClient.auth.getUser();
  const adminClient = createSupabaseAdminClient();
  if (!user || !(await isAdministrator(user.id, adminClient))) notFound();

  const courses = await loadCoursePortfolio(adminClient, {
    includeCancelled: true,
  });
  const course = courses.find((candidate) => candidate.id === courseRunId);
  if (!course) notFound();

  return (
    <main className={styles.page} id="main-content" tabIndex={-1}>
      <Link className={styles.backLink} href="/admin/reports">
        <BackIcon />
        Rapporter
      </Link>
      <header className={styles.subHero}>
        <div>
          <h1>
            <Link href={`/admin/courses/${course.id}`}>
              {course.templateCode === "T1" && course.locationName
                ? course.locationName
                : course.title}
            </Link>
          </h1>
        </div>
      </header>

      <section aria-labelledby="course-reports" className={styles.reports}>
        <h2 className="nivaa-sr-only" id="course-reports">
          Kursrapporter
        </h2>
        <div className={styles.courseReportCard}>
          <CourseReportPanel course={course} />
        </div>
      </section>
    </main>
  );
}
