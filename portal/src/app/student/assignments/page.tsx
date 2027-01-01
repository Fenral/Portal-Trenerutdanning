import Link from "next/link";

import { Status, type StatusTone } from "@/components/ui/Status";
import { describeReviewDecision } from "@/features/assessment/assignments/review-decision";
import { withCourseScope } from "@/features/courses/my-courses";
import {
  requireCourseScope,
  courseNotReady,
} from "@/features/courses/course-scope";
import {
  loadStudentLearningPath,
  type StudentLearningActivity,
} from "@/features/learning/student-learning-data";
import { examNote } from "@/features/learning/activity-links";
import { deadlineStatusView } from "@/features/learning/deadline-status";
import { loadStudentStudyTrack } from "@/features/learning/study-track-data";
import { ChevronIcon } from "@/features/learning/icons";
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
    return { label: "Til vurdering", tone: "info" };
  if (latestReview) {
    return describeReviewDecision(
      latestReview.action,
      latestReview.scale,
      latestReview.resultValue,
    );
  }
  if (submissionState === "revision_required")
    return { label: "Ikke bestått", tone: "error" };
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

/** Eksamen er bestått eller ikke; samme ord som i Læringsløp. */
function examStatus(
  activity: StudentLearningActivity,
): Readonly<{ label: string; tone: StatusTone }> | null {
  const note = examNote(activity);
  if (note === "Bestått") return { label: note, tone: "success" };
  if (note === "Ikke bestått") return { label: note, tone: "error" };
  if (note === "Til vurdering") return { label: note, tone: "info" };
  return null;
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
  if (!learningPath) courseNotReady(query);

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
  // Rekkefølgen følger fristene, som på Hjem og Tidslinje. Uten frist sist.
  assignments.sort((left, right) =>
    (deadlineByActivity.get(left.id)?.iso ?? "9999").localeCompare(
      deadlineByActivity.get(right.id)?.iso ?? "9999",
    ),
  );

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
      <header className={styles.listHeader}>
        <h1>Eksamen</h1>
      </header>
      <section>
        {assignments.length === 0 ? (
          <p>Ingen eksamener</p>
        ) : (
          <ol className="nivaa-row-list">
            {assignments.map((assignment) => {
              const status =
                examStatus(assignment) ??
                assignmentStatus(
                  assignment.completed,
                  assignment.submissionState,
                  latestReviewByActivity.get(assignment.id) ?? null,
                  deadlineByActivity.get(assignment.id)?.iso ?? null,
                  now,
                );
              const deadline = deadlineByActivity.get(assignment.id)?.label;
              return (
                <li key={assignment.id}>
                  <Link
                    className={`nivaa-row-button ${styles.listRow}`}
                    href={`${withCourseScope(
                      `/student/assignments/${assignment.id}`,
                      learningPath.courseRunId,
                    )}&fra=eksamen`}
                  >
                    <strong>{assignment.title}</strong>
                    {/* «Kommende» sier ikke mer enn datoen gjør. */}
                    {status.tone !== "neutral" ? (
                      <Status tone={status.tone}>{status.label}</Status>
                    ) : null}
                    {deadline && deadline !== "Uten frist" ? (
                      <span className={styles.listDeadline}>
                        <span className="nivaa-sr-only">Frist </span>
                        {deadline}
                      </span>
                    ) : null}
                    <ChevronIcon className={styles.chevron} />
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
