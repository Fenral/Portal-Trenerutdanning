import { StudyTrack } from "@/features/learning/StudyTrack";
import { loadStudentStudyTrack } from "@/features/learning/study-track-data";
import { requireCourseScope } from "@/features/courses/course-scope";
import { loadStudentLearningPath } from "@/features/learning/student-learning-data";
import { pageTitle } from "@/lib/brand";
import { createSupabaseServerClient } from "@/lib/supabase/server";

import { StudyPlanTabs } from "@/features/studieplan/StudyPlanTabs";
import styles from "./page.module.css";

export const dynamic = "force-dynamic";

export const metadata = {
  title: pageTitle("Studieløpet"),
};

type PageProps = Readonly<{
  searchParams: Promise<Record<string, string | undefined>>;
}>;

export default async function StudyTrackPage({ searchParams }: PageProps) {
  const [client, query] = await Promise.all([
    createSupabaseServerClient(),
    searchParams,
  ]);
  // Kurset kommer fra URL-en. Uten det plukket loaderen en vilkårlig av
  // studentens påmeldinger, og det andre kursets løp var ikke nåbart.
  const learningPath = await loadStudentLearningPath(
    client,
    await requireCourseScope(client, "/student/studielop", query),
  );

  if (!learningPath) {
    return (
      <main className={styles.page} id="main-content" tabIndex={-1}>
        <header className={styles.hero}>
          <p className="nivaa-eyebrow">Studieløpet</p>
          <h1>Løpet ditt vises her</h1>
          <p>
            Så snart kullet ditt har fått publisert samlinger og arbeidskrav,
            ser du hele løpet på denne siden.
          </p>
        </header>
      </main>
    );
  }

  const track = await loadStudentStudyTrack(client, learningPath);

  return (
    <main className={styles.page} id="main-content" tabIndex={-1}>
      <header className={styles.hero}>
        <p className="nivaa-eyebrow">{learningPath.courseTitle}</p>
        <h1 id="study-track-title">Studieplan</h1>
        <p>
          Hele kurset i rekkefølge — samlinger, frister, praksis og prøver.
          Klikk deg rett til det du skal gjøre.
        </p>
      </header>

      <StudyPlanTabs active="track" courseRunId={learningPath.courseRunId} />

      <section className={styles.card} aria-labelledby="study-track-title">
        <StudyTrack headingId="study-track-title" track={track} />
      </section>
    </main>
  );
}
