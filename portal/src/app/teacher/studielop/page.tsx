import { notFound } from "next/navigation";

import { requireTeacherCourseScope } from "@/features/access/teacher-course";
import { withTeacherScope } from "@/features/access/teacher-scope";
import { StudyTrack } from "@/features/learning/StudyTrack";
import {
  buildStudyTrack,
  type TrackRequirementInput,
} from "@/features/learning/study-track";
import { learningPathDeadline } from "@/features/learning/study-track-data";
import { pageTitle } from "@/lib/brand";
import { createSupabaseServerClient } from "@/lib/supabase/server";

import styles from "../../student/studielop/page.module.css";

export const metadata = {
  title: pageTitle("Tidslinje for kullet"),
};

export const dynamic = "force-dynamic";

type ActivityRow = Readonly<{
  id: string;
  title: string;
  activity_type: string;
  assignment_definitions:
    | Readonly<{ default_deadline: string | null }>
    | ReadonlyArray<Readonly<{ default_deadline: string | null }>>
    | null;
  practice_definitions:
    | Readonly<{ deadline_on: string | null; required_minutes: number }>
    | ReadonlyArray<
        Readonly<{ deadline_on: string | null; required_minutes: number }>
      >
    | null;
}>;

function one<Row>(value: Row | ReadonlyArray<Row> | null): Row | null {
  return Array.isArray(value) ? (value[0] ?? null) : (value as Row | null);
}

/**
 * Kurslærerens Tidslinje: samme linje som deltakeren ser, med kullets
 * samlinger og de felles fristene. Hver frist lenker dit kurslæreren følger
 * den opp. Egne frister for én deltaker står på deltakerens side.
 */
export default async function TeacherStudyTrackPage({
  searchParams,
}: Readonly<{
  searchParams: Promise<Record<string, string | undefined>>;
}>) {
  const client = await createSupabaseServerClient();
  const access = await requireTeacherCourseScope(
    client,
    "/teacher/studielop",
    await searchParams,
  );
  if (!access.isTeacher) notFound();
  const run = access.run;
  if (!run) {
    return (
      <main className={styles.page} id="main-content" tabIndex={-1}>
        <header className={styles.hero}>
          <h1>Tidslinje</h1>
          <p>Vises når du er kurslærer på et kurs.</p>
        </header>
      </main>
    );
  }
  const scoped = (href: string) => withTeacherScope(href, run.id);

  const [sessions, activities, course] = await Promise.all([
    client
      .from("course_sessions")
      .select("id,title,starts_at,ends_at,location_text")
      .eq("course_run_id", run.id)
      .order("starts_at"),
    client
      .from("activities")
      .select(
        "id,title,activity_type,learning_paths!inner(course_run_id,status),assignment_definitions(default_deadline),practice_definitions(deadline_on,required_minutes)",
      )
      .eq("learning_paths.course_run_id", run.id)
      .eq("learning_paths.status", "published")
      .in("activity_type", ["assignment", "practice"])
      .eq("required", true),
    client.from("course_runs").select("start_year").eq("id", run.id).single(),
  ]);
  for (const { error } of [sessions, activities, course]) {
    if (error) throw new Error(`TEACHER_TRACK_FAILED:${error.message}`);
  }

  const now = new Date();
  const requirements: TrackRequirementInput[] = (
    (activities.data ?? []) as unknown as ActivityRow[]
  ).map((activity) => {
    const practice = one(activity.practice_definitions);
    const deadline =
      activity.activity_type === "practice"
        ? practice?.deadline_on
        : one(activity.assignment_definitions)?.default_deadline;
    return {
      id: activity.id,
      title: activity.title,
      kind: activity.activity_type === "practice" ? "practice" : "deadline",
      detail: practice
        ? `${Math.round(practice.required_minutes / 60)} timer`
        : null,
      date: deadline ? new Date(deadline) : null,
      href:
        activity.activity_type === "practice"
          ? scoped("/teacher/practice")
          : scoped("/teacher/eksamen"),
      // Linja viser kullets plan. Hvem som har levert, står under Eksamen
      // og Praksis.
      state: "upcoming",
    };
  });

  const sessionRows = sessions.data ?? [];
  const lastSession = sessionRows.at(-1);
  const goalDate = new Date(
    Math.max(
      learningPathDeadline(
        (course.data?.start_year as number | undefined) ?? now.getFullYear(),
        lastSession ? new Date(lastSession.ends_at as string) : null,
      ).getTime(),
      ...requirements.flatMap(({ date }) => (date ? [date.getTime()] : [])),
    ),
  );

  const track = buildStudyTrack({
    sessions: sessionRows.map((session) => ({
      id: session.id as string,
      title: session.title as string,
      startsAt: new Date(session.starts_at as string),
      endsAt: new Date(session.ends_at as string),
      locationText: session.location_text as string | null,
    })),
    requirements,
    now,
    sessionHref: (sessionId) => scoped(`/teacher/sessions/${sessionId}`),
    goalHref: scoped("/teacher/studieplan"),
    goalDate: requirements.length > 0 ? goalDate : null,
  });

  return (
    <main className={styles.page} id="main-content" tabIndex={-1}>
      <header className={styles.hero}>
        <h1 id="study-track-title">Tidslinje</h1>
      </header>

      <section aria-labelledby="study-track-title" className={styles.card}>
        <StudyTrack headingId="study-track-title" track={track} />
      </section>
    </main>
  );
}
