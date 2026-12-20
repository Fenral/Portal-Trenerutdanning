import Link from "next/link";
import { notFound } from "next/navigation";

import { Status, type StatusTone } from "@/components/ui/Status";
import { describeReviewDecision } from "@/features/assessment/assignments/review-decision";
import { withCourseScope } from "@/features/courses/my-courses";
import { requireCourseScope } from "@/features/courses/course-scope";
import { loadStudentLearningPath } from "@/features/learning/student-learning-data";
import { deadlineStatusView } from "@/features/learning/deadline-status";
import { loadStudentStudyTrack } from "@/features/learning/study-track-data";
import { retakeDeadlinesLabel } from "@/features/exams/retake-deadlines";
import { pageTitle } from "@/lib/brand";
import { createSupabaseServerClient } from "@/lib/supabase/server";

import styles from "./[activityId]/page.module.css";

export const metadata = {
  title: pageTitle("Eksamen"),
};

export const dynamic = "force-dynamic";

type LatestReview = Readonly<{
  action: "request_revision" | "approve" | "grade" | "reopen";
  scale: "pass_fail" | "letter" | null;
  resultValue: string | null;
}>;

/**
 * STU-08: lista skal si det samme som detaljsiden. «Åpen» skjulte at arbeidet
 * lå til vurdering eller var sendt tilbake for utbedring — nettopp det
 * studenten trenger å vite uten å åpne hver enkelt innlevering. En F-vurdering
 * telte tidligere som «fullført» og en A som ubehandlet — begge deler brukte
 * kun `completed`/`submissionState`, som ikke skiller status fra vedtak.
 * Samme uttømmende vedtaksmapping som lærerens vurderingsside brukes her.
 */
function assignmentStatus(
  completed: boolean,
  submissionState: string | null,
  latestReview: LatestReview | null,
  deadlineIso: string | null,
  now: Date,
): Readonly<{ label: string; tone: StatusTone }> {
  if (submissionState === "submitted")
    return { label: "Sendt til vurdering", tone: "info" };
  if (latestReview) {
    return describeReviewDecision(
      latestReview.action,
      latestReview.scale,
      latestReview.resultValue,
    );
  }
  if (submissionState === "revision_required")
    return { label: "Må utbedres", tone: "warning" };
  // Ikke levert: samme fristregel som Hjem og Mine kurs (deadlineStatus),
  // så en passert frist er «Utløpt» her også — ikke et nøytralt «Ikke levert».
  const deadline = deadlineStatusView({
    deadline: deadlineIso,
    now,
    approved: completed,
  });
  if (deadline) return { label: deadline.label, tone: deadline.tone };
  return { label: "Ikke levert", tone: "neutral" };
}

type PageProps = Readonly<{
  searchParams: Promise<Record<string, string | undefined>>;
}>;

export default async function StudentAssignmentsPage({
  searchParams,
}: PageProps) {
  const [client, query] = await Promise.all([
    createSupabaseServerClient(),
    searchParams,
  ]);
  const learningPath = await loadStudentLearningPath(
    client,
    await requireCourseScope(client, "/student/assignments", query),
  );
  if (!learningPath) notFound();

  const assignments = learningPath.activities.filter(
    (activity) => activity.activityType === "assignment",
  );

  // Samme kilde som tidslinja, så fristen aldri kan avvike mellom flatene —
  // inkludert individuelle overstyringer.
  const track = await loadStudentStudyTrack(client, learningPath);
  const deadlineByActivity = new Map(
    [...track.flags, ...track.undated].map((flag) => [
      flag.id,
      { label: flag.dateLabel, iso: flag.dateIso },
    ]),
  );
  const now = new Date();

  // Statusen på assignment_submissions forteller ikke om en "graded"-rad er
  // en A eller en F (LÆR-07/STU-08); den avgjørelsen ligger i siste
  // assignment_reviews-rad. Hentes bare for de aktuelle innleveringene.
  let submissionRows: readonly Readonly<{
    id: string;
    activity_id: string;
    status: string;
  }>[] = [];
  if (assignments.length > 0) {
    const result = await client
      .from("assignment_submissions")
      .select("id,activity_id,status")
      .eq("enrollment_id", learningPath.enrollmentId)
      .in(
        "activity_id",
        assignments.map((assignment) => assignment.id),
      );
    if (result.error) {
      throw new Error(
        `STUDENT_ASSIGNMENT_SUBMISSIONS_QUERY_FAILED:${result.error.message}`,
      );
    }
    submissionRows = result.data;
  }
  const submissionIdToActivityId = new Map(
    submissionRows.map((row) => [row.id, row.activity_id]),
  );

  let reviewRows: readonly Readonly<{
    submission_id: string;
    action: LatestReview["action"];
    scale: LatestReview["scale"];
    result_value: string | null;
  }>[] = [];
  if (submissionRows.length > 0) {
    const result = await client
      .from("assignment_reviews")
      .select("submission_id,action,scale,result_value,reviewed_at")
      .in(
        "submission_id",
        submissionRows.map((row) => row.id),
      )
      .order("reviewed_at", { ascending: false });
    if (result.error) {
      throw new Error(
        `STUDENT_ASSIGNMENT_REVIEWS_QUERY_FAILED:${result.error.message}`,
      );
    }
    reviewRows = result.data;
  }

  // Nyeste vurdering vinner (rekkefølgen over er allerede synkende).
  const latestReviewByActivity = new Map<string, LatestReview>();
  for (const row of reviewRows) {
    const activityId = submissionIdToActivityId.get(row.submission_id);
    if (!activityId || latestReviewByActivity.has(activityId)) continue;
    latestReviewByActivity.set(activityId, {
      action: row.action,
      scale: row.scale,
      resultValue: row.result_value,
    });
  }

  return (
    <main className={styles.page} id="main-content" tabIndex={-1}>
      <header className={styles.hero}>
        <div>
          <p className={styles.eyebrow}>{learningPath.courseTitle}</p>
          <h1>Eksamen</h1>
          <p>Eksamenene dine, tilbakemeldinger og tidligere versjoner.</p>
        </div>
      </header>
      <section className={styles.history}>
        {assignments.length === 0 ? (
          <p>Kurset ditt har ingen eksamener å levere.</p>
        ) : (
          <ol>
            {assignments.map((assignment) => {
              const status = assignmentStatus(
                assignment.completed,
                assignment.submissionState,
                latestReviewByActivity.get(assignment.id) ?? null,
                deadlineByActivity.get(assignment.id)?.iso ?? null,
                now,
              );
              const deadline = deadlineByActivity.get(assignment.id)?.label;
              const deadlineIso =
                deadlineByActivity.get(assignment.id)?.iso ?? null;
              // Konte-fristene står bare så lenge eksamenen ikke er bestått.
              const retakes =
                deadlineIso && !assignment.completed
                  ? retakeDeadlinesLabel(deadlineIso)
                  : null;

              return (
                <li key={assignment.id}>
                  <strong>{assignment.title}</strong>
                  <p>
                    <Status tone={status.tone}>{status.label}</Status>
                    {deadline && deadline !== "Uten frist" ? (
                      <span className={styles.listDeadline}>
                        Frist {deadline}
                      </span>
                    ) : null}
                  </p>
                  {retakes ? (
                    <p className={styles.listRetakes}>
                      Ny frist ved stryk: {retakes}
                    </p>
                  ) : null}
                  <Link
                    href={`${withCourseScope(
                      `/student/assignments/${assignment.id}`,
                      learningPath.courseRunId,
                    )}&fra=eksamen`}
                  >
                    Åpne innleveringen
                  </Link>
                </li>
              );
            })}
          </ol>
        )}
      </section>
    </main>
  );
}
