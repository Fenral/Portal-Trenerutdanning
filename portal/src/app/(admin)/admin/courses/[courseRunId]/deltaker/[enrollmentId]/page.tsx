import { ChoiceField, TextField } from "@/components/ui/Field";
import { Notice } from "@/components/ui/Notice";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";

import { ConsumeNotice } from "@/components/ui/ConsumeNotice";
import { Status } from "@/components/ui/Status";
import { isAdministrator } from "@/features/access/require-administrator";
import { loadAttendanceGate } from "@/features/attendance/gate-data";
import {
  attendanceAnswer,
  svarProps,
  type AnswerKey,
} from "@/features/studieplan/answers";
import { DELETED_EMAIL_DOMAIN } from "@/features/people/participant-overview";
import { loadMoveTargets } from "@/features/courses/move-targets";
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
  deleteContactAction,
  clearAttendanceAction,
  remindAction,
  sendWelcomeAction,
  setPensumAction,
} from "./actions";
import { MoveTo } from "../../MoveTo";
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
  paminnet: { text: "Påminnelsen er på vei.", ok: true },
  "alt-paminnet": {
    text: "Deltakeren har alt fått en påminnelse i dag.",
    ok: false,
  },
  epost: { text: "Velkomst-e-posten er på vei.", ok: true },
  slettet: {
    text: "Kontaktinfoen er slettet. Fullføringen står.",
    ok: true,
  },
  pagar: {
    text: "Kurset er ikke ferdig, og deltakeren trenger e-posten for å logge inn. Meld av først, eller vent til kurset er slutt.",
    ok: false,
  },
  rolle: {
    text: "Personen har en rolle i portalen og trenger e-posten for å logge inn.",
    ok: false,
  },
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
      "id,status,course_runs!enrollments_course_run_id_fkey(title,template_id),profiles!enrollments_profile_id_fkey(display_name,normalized_email,club_name,phone)",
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
      course_runs: Readonly<{ title: string; template_id: string }>;
      profiles: Readonly<{
        display_name: string;
        normalized_email: string;
        club_name: string | null;
        phone: string | null;
      }>;
    }>;

  const [
    [course],
    onboardingByEnrollment,
    override,
    rejected,
    moveTargets,
    gate,
  ] = await Promise.all([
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
      .select("activity_id,activity_completion_states!inner(reason,is_active)")
      .eq("enrollment_id", enrollmentId)
      .eq("activity_completion_states.is_active", false),
    loadMoveTargets(admin, courseRun.template_id, courseRunId),
    // Om noe er ført: «0 %» og «Ikke ført» er to ulike svar.
    loadAttendanceGate(admin, [{ id: enrollmentId, courseRunId }]),
  ]);
  if (override.error) throw new Error(override.error.message);
  if (rejected.error) throw new Error(rejected.error.message);
  const participant = course?.participants.find(
    (candidate) => candidate.enrollmentId === enrollmentId,
  );
  if (!course || !participant) notFound();

  const attendanceRecorded =
    (gate.get(enrollmentId)?.recordedSessionCount ?? 0) > 0;
  // Fullført kurs (diplom): alle kravene er fullført, som hos deltakeren.
  const issued = enrollment.data.status === "completed";
  const attendance = attendanceAnswer({
    recorded: attendanceRecorded,
    percentage: participant.attendancePercentage,
    met: issued || participant.attendanceMet,
  });
  const contactDeleted =
    profile.normalized_email.endsWith(DELETED_EMAIL_DOMAIN);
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
              className="ds-button"
              data-variant="secondary"
              type="submit"
            >
              Godkjenn<span className="nivaa-sr-only"> {label}</span>
            </button>
          </form>
        ) : null}
        {done.length > 0 ? (
          <ReasonForm action={setPensumAction} label={label} verb="Underkjenn">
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
          <Notice tone={notice.ok ? "success" : "danger"}>{notice.text}</Notice>
          <ConsumeNotice />
        </>
      ) : null}

      <dl className={styles.facts}>
        <div>
          <dt>E-post</dt>
          <dd>
            {contactDeleted ? (
              "Slettet"
            ) : (
              <a href={`mailto:${profile.normalized_email}`}>
                {profile.normalized_email}
              </a>
            )}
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
            enrollment.data.status !== "active" ||
            contactDeleted ? null : (
              <form action={sendWelcomeAction}>
                {target}
                <button
                  className="ds-button"
                  data-variant="secondary"
                  type="submit"
                >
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
                <span {...svarProps("oppmote", { done: attendance.done })}>
                  {attendance.text}
                </span>
                {attendanceRecorded &&
                !participant.attendanceMet &&
                !override.data &&
                participant.attendancePercentage >= 80
                  ? ", ikke ferdig ført"
                  : ""}
                {override.data
                  ? `, godkjent: ${override.data.reason}`
                  : attendanceRecorded &&
                      participant.attendancePercentage < 80 &&
                      !participant.attendanceMet
                    ? ". Flyttes deltakeren til neste års kurs, gjenstår bare det som mangler."
                    : ""}
              </small>
            </div>
            <RequirementStatus done={issued || participant.attendanceMet} />
            <div className={styles.decision}>
              {override.data ? (
                <form action={clearAttendanceAction}>
                  {target}
                  <button
                    className="ds-button"
                    data-variant="secondary"
                    type="submit"
                  >
                    Fjern godkjenning
                    <span className="nivaa-sr-only"> av oppmøte</span>
                  </button>
                </form>
              ) : participant.attendanceMet ? null : (
                <ReasonForm
                  action={approveAttendanceAction}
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
              answerKey="praksis"
              done={issued || practice.every(({ id }) => completed.has(id))}
            />
            <div className={styles.decision}>
              <Link
                className="ds-button"
                data-variant="secondary"
                href={`${coursePath}/praksis`}
              >
                Åpne<span className="nivaa-sr-only"> praksis</span>
              </Link>
            </div>
          </li>
        ) : null}
        {exams.map((exam) => (
          <li className={styles.row} key={exam.id}>
            <strong>{exam.title}</strong>
            <RequirementStatus done={completed.has(exam.id)} />
            <div className={styles.decision}>
              <Link
                className="ds-button"
                data-variant="secondary"
                href={`${coursePath}/eksamen`}
              >
                Åpne<span className="nivaa-sr-only"> {exam.title}</span>
              </Link>
            </div>
          </li>
        ))}
      </ul>

      {enrollment.data.status === "active" &&
      !contactDeleted &&
      !participant.complete ? (
        <form action={remindAction}>
          {target}
          <button className="ds-button" data-variant="secondary" type="submit">
            Send påminnelse
          </button>
        </form>
      ) : null}
      {enrollment.data.status === "active" ? (
        <MoveTo
          from="start"
          courseRunId={courseRunId}
          enrollmentId={enrollmentId}
          name={profile.display_name}
          targets={moveTargets}
        />
      ) : null}
      <Link
        className="ds-button"
        data-variant="secondary"
        href={`${coursePath}/frister?deltaker=${enrollmentId}`}
      >
        Frister
      </Link>

      {contactDeleted ? null : (
        <details className="ds-details">
          <summary>Slett kontaktinfo</summary>
          <form action={deleteContactAction} className={styles.deleteContact}>
            {target}
            <p>
              Sletter e-post og telefon, og kontaktinfoen til kontaktperson og
              klubbkontakt. Personen kan ikke logge inn lenger. Navn, klubb,
              kurs og diplom blir stående. Dette kan ikke angres.
            </p>
            <ChoiceField name="confirm" required>
              Personen har bedt om sletting
            </ChoiceField>
            <button
              className="ds-button"
              data-variant="secondary"
              type="submit"
            >
              Slett
            </button>
          </form>
        </details>
      )}
    </main>
  );
}

function RequirementStatus({
  answerKey,
  done,
}: Readonly<{ answerKey?: AnswerKey; done: boolean }>) {
  return (
    <span
      className={styles.status}
      {...(answerKey ? svarProps(answerKey, { done, value: "" }) : {})}
    >
      {/* Det som mangler, ser man på knappen «Godkjenn» ved siden av. */}
      {done ? (
        <Status tone="success">Fullført</Status>
      ) : (
        <span className="nivaa-sr-only">Mangler</span>
      )}
    </span>
  );
}

function ReasonForm({
  action,
  children,
  label,
  verb,
}: Readonly<{
  action: (formData: FormData) => Promise<never>;
  children: ReactNode;
  label: string;
  verb: string;
}>) {
  return (
    <details className={styles.reason}>
      <summary
        className="ds-button"
        data-color="neutral"
        data-variant="secondary"
      >
        {verb}
        <span className="nivaa-sr-only"> {label}</span>
      </summary>
      <form action={action}>
        {children}
        <TextField
          label="Begrunnelse"
          maxLength={500}
          minLength={3}
          name="reason"
          required
        />
        <button className="ds-button" data-variant="primary" type="submit">
          {verb}
        </button>
      </form>
    </details>
  );
}
