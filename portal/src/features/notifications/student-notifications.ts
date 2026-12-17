import type { SupabaseClient } from "@supabase/supabase-js";

import type { StatusTone } from "@/components/ui/Status";
import {
  describeReviewDecision,
  type ReviewDecisionAction,
  type ReviewDecisionScale,
} from "@/features/assessment/assignments/review-decision";
import type { StudentLearningPathView } from "@/features/learning/student-learning-data";

/**
 * STU-05: studentens varselliste på startsiden.
 *
 * Hendelsene leses fra de samme radene som utløser utsendelse (vurdering,
 * individuell frist, melding) — ikke fra `outbox_events`, som er revokert for
 * `authenticated` og uansett bare beskriver e-post. Portalvarselet er derfor
 * sant også når e-posten ikke går: SMTP er ikke i drift.
 */
export type StudentNotificationKind = "review" | "deadline" | "message";

export type StudentNotification = Readonly<{
  id: string;
  kind: StudentNotificationKind;
  /** Hva som har skjedd, f.eks. «Ny vurdering». */
  label: string;
  /** Hva det gjelder: aktiviteten eller avsenderen. */
  title: string;
  /** Utfallet, vist som status med både tekst og symbol. */
  detail: string;
  tone: StatusTone;
  /** ISO-tidspunkt for hendelsen. */
  at: string;
  href: string;
}>;

export type ReviewEvent = Readonly<{
  id: string;
  activityId: string;
  activityTitle: string;
  action: ReviewDecisionAction;
  scale: ReviewDecisionScale;
  resultValue: string | null;
  at: string;
}>;

export type DeadlineEvent = Readonly<{
  id: string;
  activityId: string;
  activityTitle: string;
  deadline: string;
  at: string;
}>;

export type MessageEvent = Readonly<{
  id: string;
  enrollmentId: string;
  counterpartProfileId: string;
  counterpartName: string;
  at: string;
}>;

/**
 * Vinduet lista dekker. Merk at dette IKKE er en ulest-markør: portalen har
 * ingen lesetilstand for vurderinger og fristoverstyringer, så etikettene sier
 * hva de faktisk er («Vurdering», «Individuell frist») og ikke «Ny …». Bare
 * meldinger har `read_at`, og bare de kalles «Ny melding».
 */
const DEFAULT_WINDOW_DAYS = 30;
const DEFAULT_LIMIT = 6;
const DAY_MS = 24 * 60 * 60 * 1000;

const DEADLINE_FORMAT = new Intl.DateTimeFormat("nb-NO", {
  dateStyle: "long",
  timeStyle: "short",
  timeZone: "Europe/Oslo",
});

export type StudentNotificationList = Readonly<{
  items: readonly StudentNotification[];
  /** Hvor mange hendelser vinduet inneholder totalt — også de som ikke vises. */
  totalInWindow: number;
}>;

export function buildStudentNotifications(
  input: Readonly<{
    reviews: readonly ReviewEvent[];
    deadlines: readonly DeadlineEvent[];
    messages: readonly MessageEvent[];
    now: Date;
    windowDays?: number;
    limit?: number;
  }>,
): StudentNotificationList {
  const cutoff =
    input.now.getTime() - (input.windowDays ?? DEFAULT_WINDOW_DAYS) * DAY_MS;

  const items: StudentNotification[] = [
    ...input.reviews.map((review) => {
      // Samme vedtaksmapping som innleveringslista og lærerens historikk:
      // en F skal ikke bli «Godkjent» fordi varselet har sin egen kopi.
      const decision = describeReviewDecision(
        review.action,
        review.scale,
        review.resultValue,
      );
      return {
        id: `review:${review.id}`,
        kind: "review" as const,
        label: "Vurdering",
        title: review.activityTitle,
        detail: decision.label,
        tone: decision.tone,
        at: review.at,
        href: `/student/assignments/${review.activityId}`,
      };
    }),
    ...input.deadlines.map((deadline) => ({
      id: `deadline:${deadline.id}`,
      kind: "deadline" as const,
      label: "Individuell frist",
      title: deadline.activityTitle,
      detail: `Frist ${DEADLINE_FORMAT.format(new Date(deadline.deadline))}`,
      tone: "info" as const,
      at: deadline.at,
      href: `/student/assignments/${deadline.activityId}`,
    })),
    ...input.messages.map((message) => ({
      id: `message:${message.id}`,
      kind: "message" as const,
      label: "Ny melding",
      title: message.counterpartName,
      detail: "Ulest melding",
      tone: "info" as const,
      at: message.at,
      href: `/student/messages/${message.enrollmentId}/${message.counterpartProfileId}`,
    })),
  ];

  const inWindow = items
    .filter((item) => new Date(item.at).getTime() >= cutoff)
    .sort((left, right) => right.at.localeCompare(left.at));

  return {
    items: inWindow.slice(0, input.limit ?? DEFAULT_LIMIT),
    totalInWindow: inWindow.length,
  };
}

function assertNoQueryError(error: { message: string } | null): void {
  if (error)
    throw new Error(`STUDENT_NOTIFICATIONS_QUERY_FAILED:${error.message}`);
}

export async function loadStudentNotifications(
  client: SupabaseClient,
  options: Readonly<{
    learningPath: StudentLearningPathView;
    viewerProfileId: string;
    now?: Date;
    limit?: number;
  }>,
): Promise<StudentNotificationList> {
  const { learningPath, viewerProfileId } = options;
  const titleByActivity = new Map(
    learningPath.activities.map((activity) => [activity.id, activity.title]),
  );

  const [submissions, overrides, messages] = await Promise.all([
    client
      .from("assignment_submissions")
      .select("id,activity_id")
      .eq("enrollment_id", learningPath.enrollmentId),
    client
      .from("assignment_deadline_overrides")
      .select("id,activity_id,deadline,created_at")
      .eq("enrollment_id", learningPath.enrollmentId),
    // Kun uleste meldinger til meg selv er et varsel; egne sendte meldinger
    // og allerede leste tråder er ikke nytt.
    client
      .from("messages")
      .select("id,enrollment_id,sender_profile_id,created_at")
      .eq("recipient_profile_id", viewerProfileId)
      .is("read_at", null),
  ]);
  assertNoQueryError(submissions.error);
  assertNoQueryError(overrides.error);
  assertNoQueryError(messages.error);

  const submissionRows = (submissions.data ?? []) as ReadonlyArray<{
    id: string;
    activity_id: string;
  }>;
  const activityBySubmission = new Map(
    submissionRows.map((row) => [row.id, row.activity_id]),
  );

  const [reviews, counterparts] = await Promise.all([
    submissionRows.length === 0
      ? Promise.resolve({ data: [], error: null })
      : client
          .from("assignment_reviews")
          .select("id,submission_id,action,scale,result_value,reviewed_at")
          .in("submission_id", [...activityBySubmission.keys()]),
    // Definer-RPC: studenten kan ikke lese lærerprofiler via profiles-RLS.
    (messages.data ?? []).length === 0
      ? Promise.resolve({ data: [], error: null })
      : client.rpc("message_thread_counterparts"),
  ]);
  assertNoQueryError(reviews.error);
  assertNoQueryError(counterparts.error);

  const nameByProfile = new Map(
    (
      (counterparts.data ?? []) as ReadonlyArray<{
        profile_id: string;
        display_name: string;
      }>
    ).map((row) => [row.profile_id, row.display_name]),
  );
  const titleOf = (activityId: string) =>
    titleByActivity.get(activityId) ?? "Aktivitet";

  return buildStudentNotifications({
    now: options.now ?? new Date(),
    limit: options.limit,
    reviews: (
      (reviews.data ?? []) as ReadonlyArray<{
        id: string;
        submission_id: string;
        action: ReviewDecisionAction;
        scale: ReviewDecisionScale;
        result_value: string | null;
        reviewed_at: string;
      }>
    ).flatMap((row) => {
      const activityId = activityBySubmission.get(row.submission_id);
      return activityId
        ? [
            {
              id: row.id,
              activityId,
              activityTitle: titleOf(activityId),
              action: row.action,
              scale: row.scale,
              resultValue: row.result_value,
              at: row.reviewed_at,
            },
          ]
        : [];
    }),
    deadlines: (
      (overrides.data ?? []) as ReadonlyArray<{
        id: string;
        activity_id: string;
        deadline: string;
        created_at: string;
      }>
    ).map((row) => ({
      id: row.id,
      activityId: row.activity_id,
      activityTitle: titleOf(row.activity_id),
      deadline: row.deadline,
      at: row.created_at,
    })),
    messages: (
      (messages.data ?? []) as ReadonlyArray<{
        id: string;
        enrollment_id: string;
        sender_profile_id: string;
        created_at: string;
      }>
    ).map((row) => ({
      id: row.id,
      enrollmentId: row.enrollment_id,
      counterpartProfileId: row.sender_profile_id,
      counterpartName: nameByProfile.get(row.sender_profile_id) ?? "Kurslærer",
      at: row.created_at,
    })),
  });
}
