import { notFound } from "next/navigation";

import { requireTeacherCourseScope } from "@/features/access/teacher-course";
import { StudyTrack } from "@/features/learning/StudyTrack";
import cardStyles from "@/features/learning/CourseSessions.module.css";
import { loadTeacherStudyTrack } from "@/features/learning/teacher-study-track";
import { pageTitle } from "@/lib/brand";
import { createSupabaseServerClient } from "@/lib/supabase/server";

import styles from "../teacher.module.css";

export const metadata = {
  title: pageTitle("Studieplan for kullet"),
};

export const dynamic = "force-dynamic";

/**
 * Kurslærerens Studieplan: samme menypunkt som studentens, med hele løpet
 * for kullet (samlinger, frister, praksis og prøver). Tidslinja lå før
 * øverst på Pensum, men pensum er lesestoffet; løpet hører til Studieplan.
 */
export default async function TeacherStudyPlanPage({
  searchParams,
}: Readonly<{
  searchParams: Promise<Record<string, string | undefined>>;
}>) {
  const client = await createSupabaseServerClient();
  const access = await requireTeacherCourseScope(
    client,
    "/teacher/studieplan",
    await searchParams,
  );
  if (!access.isTeacher) notFound();
  const run = access.run;

  if (!run) {
    return (
      <main className={styles.page} id="main-content" tabIndex={-1}>
        <header className={styles.hero}>
          <div>
            <h1>Studieplan</h1>
            <p>Studieplanen vises her når du er kurslærer på et kurs.</p>
          </div>
        </header>
      </main>
    );
  }

  const pathResult = await client
    .from("learning_paths")
    .select("id")
    .eq("course_run_id", run.id)
    .eq("status", "published")
    .limit(1)
    .maybeSingle();
  if (pathResult.error) {
    throw new Error(
      `TEACHER_STUDY_PLAN_QUERY_FAILED:${pathResult.error.message}`,
    );
  }

  const track = await loadTeacherStudyTrack(
    client,
    run.id,
    pathResult.data?.id ?? null,
  );

  return (
    <main className={styles.page} id="main-content" tabIndex={-1}>
      <header className={styles.hero}>
        <div>
          <p className={styles.eyebrow}>{run.title}</p>
          <h1>Studieplan</h1>
          <p>
            Hele løpet for kullet i rekkefølge: samlinger, frister, praksis og
            prøver.
          </p>
        </div>
      </header>

      {track ? (
        <section
          aria-labelledby="teacher-track-title"
          className={cardStyles.card}
        >
          <h2 id="teacher-track-title">Hele løpet</h2>
          <StudyTrack
            headingId="teacher-track-title"
            subheadingLevel={3}
            track={track}
          />
        </section>
      ) : (
        <section className={styles.queue} aria-label="Studieplan">
          <div className={styles.empty}>
            <h2>Løpet er ikke publisert ennå</h2>
            <p>
              Løpet vises her når samlinger og læringsløp er publisert for
              kurset.
            </p>
          </div>
        </section>
      )}
    </main>
  );
}
