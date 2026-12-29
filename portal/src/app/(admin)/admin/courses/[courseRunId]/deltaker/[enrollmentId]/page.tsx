import Link from "next/link";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";

import { ConsumeNotice } from "@/components/ui/ConsumeNotice";
import { Status } from "@/components/ui/Status";
import { isAdministrator } from "@/features/access/require-administrator";
import { BackIcon } from "@/features/learning/icons";
import { isPensumType } from "@/features/learning/pensum";
import {
  loadCourseOnboarding,
  signInLabel,
  welcomeLabel,
} from "@/features/notifications/undelivered";
import {
  loadMatrixCourses,
  type MatrixActivity,
} from "@/features/reporting/completion-matrix";
import { pageTitle } from "@/lib/brand";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";

import {
  approveAttendanceAction,
  clearAttendanceAction,
  sendWelcomeAction,
  setPensumAction,
} from "./actions";
import styles from "./page.module.css";

export const metadata = {
  title: pageTitle("Deltaker"),
};

export const dynamic = "force-dynamic";

const notices: Readonly<
  Record<string, Readonly<{ text: string; ok: boolean }>>
> = {
  godkjent: { text: "Godkjent.", ok: true },
  underkjent: {
    text: "Underkjent. Deltakeren kan ta det på nytt.",
    ok: true,
  },
  "oppmote-fjernet": {
    text: "Godkjenningen er fjernet. Det førte oppmøtet gjelder.",
    ok: true,
  },
  epost: { text: "Velkomst-e-posten er på vei.", ok: true },
  begrunnelse: { text: "Skriv en begrunnelse på minst tre tegn.", ok: false },
  feil: { text: "Endringen ble ikke lagret. Prøv igjen.", ok: false },
};

type PageProps = Readonly<{
  params: Promise<{ courseRunId: string; enrollmentId: string }>;
  searchParams: Promise<{ notice?: string }>;
}>;

/** Administratorens side for én deltaker: godkjenne, underkjenne, følge opp. */
export default async function AdminParticipantPage({
  params,
  searchParams,
}: PageProps) {
  const [{ courseRunId, enrollmentId }, query, client] = await Promise.all([
    params,
    searchParams,
    createSupabaseServerClient(),
  ]);
  const {
    data: { user },
  } = await client.auth.getUser();
  const admin = createSupabaseAdminClient();
  if (!user || !(await isAdministrator(user.id, admin))) notFound();

  const enrollment = await admin
    .from("enrollments")
    .select(
      "id,status,course_runs!enrollments_course_run_id_fkey(title),profiles!enrollments_profile_id_fkey(display_name,normalized_email,club_name,phone)",
    )
    .eq("id", enrollmentId)
    .eq("course_run_id", courseRunId)
    .maybeSingle();
  if (
    enrollment.error ||
    !enrollment.data ||
    enrollment.data.status === "withdrawn"
  ) {
    notFound();
  }
  const { course_runs: courseRun, profiles: profile } =
    enrollment.data as unknown as Readonly<{
      course_runs: Readonly<{ title: string }>;
      profiles: Readonly<{
        display_name: string;
        normalized_email: string;
        club_name: string | null;
        phone: string | null;
      }>;
    }>;

  const [[course], onboardingByEnrollment, override, rejected] =
    await Promise.all([
      loadMatrixCourses(client, [courseRunId]),
      loadCourseOnboarding(client, courseRunId),
      admin
        .from("completion_overrides")
        .select("reason")
        .eq("enrollment_id", enrollmentId)
        .eq("gate_code", "attendance")
        .maybeSingle(),
      admin
        .from("activity_completions")
        .select(
          "activity_id,activity_completion_states!inner(reason,is_active)",
        )
        .eq("enrollment_id", enrollmentId)
        .eq("activity_completion_states.is_active", false),
    ]);
  if (override.error) throw new Error(override.error.message);
  if (rejected.error) throw new Error(rejected.error.message);
  const participant = course?.participants.find(
    (candidate) => candidate.enrollmentId === enrollmentId,
  );
  if (!course || !participant) notFound();

  const onboarding = onboardingByEnrollment.get(enrollmentId);
  const completed = new Set(participant.completed);
  const rejectedReason = new Map(
    (rejected.data ?? []).map((row) => {
      const state = row.activity_completion_states as unknown as
        { reason: string | null } | { reason: string | null }[];
      return [
        row.activity_id as string,
        (Array.isArray(state) ? state[0] : state)?.reason ?? null,
      ];
    }),
  );
  const themes = Map.groupBy(
    course.activities.filter((activity) => isPensumType(activity.type)),
    (activity) => activity.moduleTitle,
  );
  const practice = course.activities.filter(
    (activity) => activity.type === "practice",
  );
  const exams = course.activities.filter(
    (activity) => !isPensumType(activity.type) && activity.type !== "practice",
  );
  const coursePath = `/admin/courses/${courseRunId}`;
  const notice = query.notice ? notices[query.notice] : undefined;
  const target = (
    <>
      <input name="courseRunId" type="hidden" value={courseRunId} />
      <input name="enrollmentId" type="hidden" value={enrollmentId} />
    </>
  );

  /** Godkjenn med ett trykk, underkjenn med begrunnelse. */
  function decision(activities: readonly MatrixActivity[], label: string) {
    const missing = activities.filter(({ id }) => !completed.has(id));
    const done = activities.filter(({ id }) => completed.has(id));
    return (
      <div className={styles.decision}>
        {missing.length > 0 ? (
          <form action={setPensumAction}>
            {target}
            <input name="approved" type="hidden" value="true" />
            {missing.map(({ id }) => (
              <input key={id} name="activityId" type="hidden" value={id} />
            ))}
            <button
              className="nivaa-button nivaa-button--secondary"
              type="submit"
            >
              Godkjenn<span className="nivaa-sr-only"> {label}</span>
            </button>
          </form>
        ) : null}
        {done.length > 0 ? (
          <ReasonForm
            action={setPensumAction}
            id={done[0].id}
            label={label}
            verb="Underkjenn"
          >
            {target}
            <input name="approved" type="hidden" value="false" />
            {done.map(({ id }) => (
              <input key={id} name="activityId" type="hidden" value={id} />
            ))}
          </ReasonForm>
        ) : null}
      </div>
    );
  }

  return (
    <main className={styles.page} id="main-content" tabIndex={-1}>
      <Link
        className={styles.backLink}
        href={`${coursePath}#deltaker-${enrollmentId}`}
      >
        <BackIcon />
        {courseRun.title}
      </Link>
      <header className={styles.hero}>
        <h1>{profile.display_name}</h1>
        {participant.complete ? (
          <Status tone="success">Fullført alt</Status>
        ) : null}
      </header>
      {notice ? (
        <>
          <p
            className={styles.notice}
            data-error={!notice.ok || undefined}
            role={notice.ok ? "status" : "alert"}
          >
            {notice.text}
          </p>
          <ConsumeNotice />
        </>
      ) : null}

      <dl className={styles.facts}>
        <div>
          <dt>E-post</dt>
          <dd>
            <a href={`mailto:${profile.normalized_email}`}>
              {profile.normalized_email}
            </a>
          </dd>
        </div>
        {profile.phone ? (
          <div>
            <dt>Telefon</dt>
            <dd>
              <a href={`tel:${profile.phone.replace(/\s+/g, "")}`}>
                {profile.phone}
              </a>
            </dd>
          </div>
        ) : null}
        {profile.club_name ? (
          <div>
            <dt>Klubb</dt>
            <dd>{profile.club_name}</dd>
          </div>
        ) : null}
        {onboarding?.contactEmail ? (
          <div>
            <dt>Klubbkontakt</dt>
            <dd>
              <a href={`mailto:${onboarding.contactEmail}`}>
                {onboarding.contactName ?? onboarding.contactEmail}
              </a>
            </dd>
          </div>
        ) : null}
        <div>
          <dt>Innlogging</dt>
          <dd>{signInLabel(onboarding?.lastSignInAt ?? null)}</dd>
        </div>
        <div>
          <dt>Velkomst-e-post</dt>
          <dd>
            {welcomeLabel(onboarding?.welcome ?? null)}
            {onboarding?.welcome?.outcome === "queued" ||
            enrollment.data.status !== "active" ? null : (
              <form action={sendWelcomeAction}>
                {target}
                <button className={styles.textButton} type="submit">
                  {onboarding?.welcome ? "Send på nytt" : "Send"}
                  <span className="nivaa-sr-only"> velkomst-e-post</span>
                </button>
              </form>
            )}
          </dd>
        </div>
      </dl>

      <ul className={styles.requirements}>
        <li>
          <div className={styles.row}>
            <div>
              <strong>Oppmøte</strong>
              <small>
                {participant.attendancePercentage} %
                {override.data
                  ? `, godkjent: ${override.data.reason}`
                  : participant.attendanceMet
                    ? ""
                    : ", under 80 % betyr at kurset må tas på nytt"}
              </small>
            </div>
            <RequirementStatus done={participant.attendanceMet} />
            <div className={styles.decision}>
              {override.data ? (
                <form action={clearAttendanceAction}>
                  {target}
                  <button
                    className="nivaa-button nivaa-button--secondary"
                    type="submit"
                  >
                    Fjern godkjenning
                    <span className="nivaa-sr-only"> av oppmøte</span>
                  </button>
                </form>
              ) : participant.attendanceMet ? null : (
                <ReasonForm
                  action={approveAttendanceAction}
                  id="attendance"
                  label="oppmøte"
                  verb="Godkjenn"
                >
                  {target}
                </ReasonForm>
              )}
            </div>
          </div>
        </li>

        {[...themes].map(([title, activities]) => {
          const count = activities.filter(({ id }) => completed.has(id)).length;
          const done = count === activities.length;
          return (
            <li key={title}>
              <div className={styles.row}>
                <details className={styles.theme}>
                  <summary>
                    <strong>{title}</strong>
                    <small>
                      {count} av {activities.length}
                    </small>
                  </summary>
                  <ul>
                    {activities.map((activity) => (
                      <li className={styles.row} key={activity.id}>
                        <div>
                          {activity.title}
                          {rejectedReason.has(activity.id) ? (
                            <small>
                              Underkjent: {rejectedReason.get(activity.id)}
                            </small>
                          ) : null}
                        </div>
                        <RequirementStatus done={completed.has(activity.id)} />
                        {decision([activity], activity.title)}
                      </li>
                    ))}
                  </ul>
                </details>
                <RequirementStatus done={done} />
                {decision(activities, title)}
              </div>
            </li>
          );
        })}

        {practice.length > 0 ? (
          <li className={styles.row}>
            <strong>Praksis</strong>
            <RequirementStatus
              done={practice.every(({ id }) => completed.has(id))}
            />
            <div className={styles.decision} />
          </li>
        ) : null}
        {exams.map((exam) => (
          <li className={styles.row} key={exam.id}>
            <strong>{exam.title}</strong>
            <RequirementStatus done={completed.has(exam.id)} />
            <div className={styles.decision}>
              <Link
                className="nivaa-button nivaa-button--secondary"
                href={`${coursePath}/eksamen`}
              >
                Åpne<span className="nivaa-sr-only"> {exam.title}</span>
              </Link>
            </div>
          </li>
        ))}
      </ul>

      <Link
        className="nivaa-button nivaa-button--secondary"
        href={`${coursePath}/frister?deltaker=${enrollmentId}`}
      >
        Frister
      </Link>
    </main>
  );
}

function RequirementStatus({ done }: Readonly<{ done: boolean }>) {
  return (
    <span className={styles.status}>
      <Status tone={done ? "success" : "neutral"}>
        {done ? "Fullført" : "Mangler"}
      </Status>
    </span>
  );
}

function ReasonForm({
  action,
  children,
  id,
  label,
  verb,
}: Readonly<{
  action: (formData: FormData) => Promise<never>;
  children: ReactNode;
  id: string;
  label: string;
  verb: string;
}>) {
  return (
    <details className={styles.reason}>
      <summary>
        {verb}
        <span className="nivaa-sr-only"> {label}</span>
      </summary>
      <form action={action}>
        {children}
        <label htmlFor={`${verb}-${id}`}>
          Begrunnelse
          <input
            id={`${verb}-${id}`}
            maxLength={500}
            minLength={3}
            name="reason"
            required
          />
        </label>
        <button className="nivaa-button nivaa-button--primary" type="submit">
          {verb}
        </button>
      </form>
    </details>
  );
}
