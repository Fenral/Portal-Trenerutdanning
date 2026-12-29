import { loadDiploma } from "@/features/completion/load-diploma";
import { requireCourseScope } from "@/features/courses/course-scope";
import { loadCourseSchedule } from "@/features/learning/course-timeline-data";
import { loadStudentLearningPath } from "@/features/learning/student-learning-data";
import { loadPracticePlan } from "@/features/practice/plan-data";
import type { PracticePlan } from "@/features/practice/plan-model";
import { LearningPathPage } from "@/features/studieplan/LearningPathPage";
import styles from "@/features/studieplan/LearningPathPage.module.css";
import {
  buildStudyPlanView,
  loadOwnAttendance,
  loadRequirementAttempts,
} from "@/features/studieplan/requirements";
import { pageTitle } from "@/lib/brand";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export const metadata = {
  title: pageTitle("Læringsløp"),
};

type PageProps = Readonly<{
  searchParams: Promise<Record<string, string | undefined>>;
}>;

const DEADLINE_PREFIX = "deadline-";

export default async function StudyPlanPage({ searchParams }: PageProps) {
  const [client, query] = await Promise.all([
    createSupabaseServerClient(),
    searchParams,
  ]);
  const learningPath = await loadStudentLearningPath(
    client,
    await requireCourseScope(client, "/student/studieplan", query),
  );

  if (!learningPath) {
    return (
      <main className={styles.page} id="main-content" tabIndex={-1}>
        <header className={styles.top}>
          <h1>Læringsløpet vises her</h1>
          <p>Når læringsløpet er publisert, ser du alle kravene her.</p>
        </header>
      </main>
    );
  }

  const [attendance, attempts, schedule, diploma] = await Promise.all([
    loadOwnAttendance(client, learningPath.courseRunId),
    loadRequirementAttempts(client, learningPath.enrollmentId),
    loadCourseSchedule(client, learningPath),
    loadDiploma(client, learningPath.courseRunId),
  ]);
  const view = buildStudyPlanView(
    learningPath,
    attendance?.total ?? null,
    attempts,
  );

  let practicePlan: PracticePlan | null = null;
  if (view?.practice) {
    try {
      practicePlan = await loadPracticePlan(client, view.practice.id);
    } catch {
      // Uten plan vises tallene fra kravene alene.
    }
  }

  // Fristene finnes allerede i tidslinja, med individuell overstyring.
  const deadlines = new Map(
    (schedule?.timeline.events ?? []).flatMap((event) =>
      event.id.startsWith(DEADLINE_PREFIX) && event.dateLabel
        ? [[event.id.slice(DEADLINE_PREFIX.length), event.dateLabel] as const]
        : [],
    ),
  );

  return (
    <LearningPathPage
      attendance={attendance}
      deadlines={deadlines}
      diploma={diploma}
      learningPath={learningPath}
      openRow={query.krav ?? null}
      openThemeId={query.tema ?? null}
      practicePlan={practicePlan}
      view={view}
    />
  );
}
