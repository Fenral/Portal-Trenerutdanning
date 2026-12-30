import Link from "next/link";
import { redirect } from "next/navigation";

import { OpenOnHash } from "@/components/ui/OpenOnHash";
import { PinIcon } from "@/features/announcements/PinIcon";
import { loadCourseAnnouncements } from "@/features/announcements/data";
import styles from "@/features/announcements/Announcements.module.css";
import {
  COURSE_SCOPE_PARAM,
  MY_COURSES_PATH,
} from "@/features/courses/my-courses";
import { requireCourseScope } from "@/features/courses/course-scope";
import { BackIcon, ChevronIcon } from "@/features/learning/icons";
import { loadStudentLearningPath } from "@/features/learning/student-learning-data";
import { pageTitle } from "@/lib/brand";
import { createSupabaseServerClient } from "@/lib/supabase/server";

import pageStyles from "@/features/home/StudentDashboard.module.css";

export const dynamic = "force-dynamic";

export const metadata = {
  title: pageTitle("Tavle"),
};

const DATE = new Intl.DateTimeFormat("nb-NO", {
  day: "numeric",
  month: "short",
  timeZone: "Europe/Oslo",
});

type PageProps = Readonly<{
  searchParams: Promise<Record<string, string | undefined>>;
}>;

/**
 * Hele tavla for kurset: festet beskjed først, så nyeste først. Teksten ligger
 * ett klikk inn; lenker rett til en beskjed (Hjem og e-post) åpner den.
 */
export default async function StudentBoardPage({ searchParams }: PageProps) {
  const [client, query] = await Promise.all([
    createSupabaseServerClient(),
    searchParams,
  ]);
  const learningPath = await loadStudentLearningPath(
    client,
    await requireCourseScope(client, "/student/tavle", query),
  );
  if (!learningPath) redirect(MY_COURSES_PATH);

  const announcements = [
    ...(await loadCourseAnnouncements(client, learningPath.courseRunId)),
  ].sort((left, right) => Number(right.pinned) - Number(left.pinned));

  return (
    <main className={pageStyles.page} id="main-content" tabIndex={-1}>
      <Link
        className="nivaa-text-link"
        href={`/student?${COURSE_SCOPE_PARAM}=${encodeURIComponent(learningPath.courseRunId)}`}
      >
        <BackIcon /> Hjem
      </Link>
      <h1>Tavle</h1>
      <OpenOnHash />

      {announcements.length === 0 ? (
        <p className={styles.empty}>Ingen beskjeder ennå.</p>
      ) : (
        <ol className={styles.board} data-collapsible role="list">
          {announcements.map((item) => (
            <li
              data-pinned={item.pinned || undefined}
              id={item.id}
              key={item.id}
            >
              <details>
                <summary>
                  <h2>
                    {item.pinned ? (
                      <>
                        <PinIcon />
                        <span className="nivaa-sr-only">Festet: </span>
                      </>
                    ) : null}
                    {item.title}
                  </h2>
                  <span className={styles.meta}>
                    {DATE.format(new Date(item.createdAt))}
                  </span>
                  <ChevronIcon className={styles.chevron} />
                </summary>
                <span className={styles.meta}>{item.authorName}</span>
                {item.body ? <p>{item.body}</p> : null}
                {item.linkUrl ? (
                  <a
                    className={styles.linkOut}
                    href={item.linkUrl}
                    rel="noreferrer"
                    target="_blank"
                  >
                    Åpne
                    <span className="nivaa-sr-only"> (åpnes i ny fane)</span>
                  </a>
                ) : null}
              </details>
            </li>
          ))}
        </ol>
      )}
    </main>
  );
}
