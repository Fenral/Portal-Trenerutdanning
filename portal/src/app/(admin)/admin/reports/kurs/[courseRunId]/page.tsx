import Link from "next/link";
import { notFound } from "next/navigation";

import { isAdministrator } from "@/features/access/require-administrator";
import {
  loadCoursePortfolio,
  loadParticipantCounts,
} from "@/features/courses/portfolio";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { pageTitle } from "@/lib/brand";
import { countLabel } from "@/lib/plural";

import { CourseReportPanel } from "../../CourseReportPanel";
import styles from "../../page.module.css";

export const metadata = {
  title: pageTitle("Kursrapporter"),
};

export const dynamic = "force-dynamic";

type CourseReportsPageProps = Readonly<{
  params: Promise<{ courseRunId: string }>;
}>;

const LEVEL_NAMES = { T1: "Trener 1", T2: "Trener 2", T3: "Trener 3" };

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

  const [courses, counts] = await Promise.all([
    loadCoursePortfolio(adminClient),
    loadParticipantCounts(adminClient),
  ]);
  const course = courses.find((candidate) => candidate.id === courseRunId);
  if (!course) notFound();

  return (
    <main className={styles.page} id="main-content" tabIndex={-1}>
      <Link className={styles.backLink} href="/admin/reports">
        ← Rapporter
      </Link>
      <header className={styles.subHero}>
        <span className={styles.level}>{course.templateCode}</span>
        <div>
          <p className={styles.eyebrow}>
            Rapporter · {LEVEL_NAMES[course.templateCode]}
          </p>
          <h1>{course.locationName ?? course.title}</h1>
          <p>
            {course.title} · {course.displayYear} ·{" "}
            {countLabel(counts.get(course.id) ?? 0, "deltaker", "deltakere")}
            {" · "}
            {countLabel(course.sessions.length, "samling", "samlinger")}
          </p>
        </div>
      </header>

      <section aria-labelledby="course-reports" className={styles.reports}>
        <div className={styles.sectionHeading}>
          <div>
            <h2 id="course-reports">Kursrapporter</h2>
            <p>Hver rapport som Excel eller PDF, og NIF-årsrapporten.</p>
          </div>
        </div>
        <div className={styles.courseReportCard}>
          <CourseReportPanel course={course} />
        </div>
      </section>
    </main>
  );
}
