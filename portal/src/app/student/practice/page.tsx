import { randomUUID } from "node:crypto";

import Link from "next/link";
import { notFound } from "next/navigation";

import { clampPercentage } from "@/components/ui/Progress";
import {
  COURSE_SCOPE_PARAM,
  osloIsoDate,
  withCourseScope,
} from "@/features/courses/my-courses";
import { loadEnrollmentAttempts } from "@/features/assessment/attempts";
import { loadPracticePlan } from "@/features/practice/plan-data";
import type { PracticePlan } from "@/features/practice/plan-model";
import { PracticePlanView } from "@/features/practice/PracticePlanView";
import { requireCourseScope } from "@/features/courses/course-scope";
import { loadStudentLearningPath } from "@/features/learning/student-learning-data";
import { loadAttestorsByEntry } from "@/features/practice/attestor-data";
import { loadStudentPractice } from "@/features/practice/data";
import { PracticeAttestors } from "@/features/practice/PracticeAttestors";
import { loadSupervisorStatus } from "@/features/practice/supervisor-data";
import styles from "@/features/practice/practice.module.css";
import { createSupabaseServerClient } from "@/lib/supabase/server";

import { addPracticeEntryAction, submitPracticeAction } from "./actions";
import { pageTitle } from "@/lib/brand";

export const metadata = {
  title: pageTitle("Praksistimer"),
};

export const dynamic = "force-dynamic";

type PageProps = Readonly<{
  searchParams: Promise<{
    notice?: string;
    krav?: string;
    [COURSE_SCOPE_PARAM]?: string;
  }>;
}>;

const dateFormatter = new Intl.DateTimeFormat("nb-NO", {
  dateStyle: "medium",
  timeZone: "Europe/Oslo",
});

function formatDuration(minutes: number): string {
  const hours = Math.floor(minutes / 60);
  const remainder = minutes % 60;
  return remainder === 0 ? `${hours} t` : `${hours} t ${remainder} min`;
}

function noticeCopy(notice: string | undefined): string | null {
  if (notice === "entry-added") return "Praksistimene er lagt til.";
  if (notice === "attestor-added") return "Attestanten er lagt til.";
  if (notice === "attestor-removed") return "Attestanten er fjernet.";
  if (notice === "attestor-error")
    return "Vi fikk ikke lagret attestanten. Prøv igjen.";
  if (notice === "submitted") return "Praksisen er sendt til godkjenning.";
  if (notice === "planning-limit")
    return "Planlegging kan utgjøre maksimalt 9 av 45 timer.";
  if (notice === "duration") return "Skriv inn en gyldig varighet.";
  if (notice === "date") return "Datoen kan ikke være frem i tid.";
  if (notice === "incomplete")
    return "Du må registrere minst 45 timer før du kan sende inn.";
  if (notice === "entry-error")
    return "Timene kunne ikke legges til. Kontroller feltene og prøv igjen.";
  if (notice === "submit-error")
    return "Praksisen kunne ikke sendes inn. Prøv igjen.";
  return null;
}

export default async function StudentPracticePage({ searchParams }: PageProps) {
  const [client, query] = await Promise.all([
    createSupabaseServerClient(),
    searchParams,
  ]);
  const learningPath = await loadStudentLearningPath(
    client,
    await requireCourseScope(client, "/student/practice", query),
  );
  const activity = learningPath?.activities.find(
    (candidate) => candidate.activityType === "practice",
  );
  if (!learningPath) notFound();

  // Kurset finnes og deltakeren er påmeldt, men løpet har ingen praksislogg
  // (som Trener 2 · 2026). «Ingen tilgang» ville vært feil beskjed.
  if (!activity) {
    return (
      <main className={styles.page} id="main-content" tabIndex={-1}>
        <header className={styles.hero}>
          <div>
            <h1>Praksis</h1>
            <p>
              Dette kurset har ingen praksislogg med timer. Praksisen leveres
              under Eksamen.
            </p>
            <p>
              <Link
                className="nivaa-button nivaa-button--primary"
                href={withCourseScope(
                  "/student/assignments",
                  learningPath.courseRunId,
                )}
              >
                Til Eksamen
              </Link>
            </p>
          </div>
        </header>
      </main>
    );
  }

  // Praksis med arbeidskrav (Trener 1 og 2) har egen side. Løp uten krav
  // (som Trener 3) beholder den enkle timelisten under.
  let plan: PracticePlan | null = null;
  try {
    plan = await loadPracticePlan(client, activity.id);
  } catch {
    plan = null;
  }
  if (plan && plan.requirements.length > 0) {
    const [supervisorStatus, attempts] = await Promise.all([
      loadSupervisorStatus(client, {
        enrollmentId: plan.enrollmentId,
        activityId: plan.activityId,
      }),
      loadEnrollmentAttempts(client, [plan.enrollmentId]),
    ]);
    return (
      <PracticePlanView
        attempt={attempts.find(plan.enrollmentId, plan.activityId)}
        notice={query.notice}
        plan={plan}
        preselectRequirementId={query.krav}
        supervisorStatus={supervisorStatus}
        today={osloIsoDate(new Date())}
      />
    );
  }

  let practice;
  try {
    practice = await loadStudentPractice(client, activity.id);
  } catch {
    notFound();
  }

  const requiredHours = practice.requiredMinutes / 60;
  const totalHours = practice.totalMinutes / 60;
  // Delt klamring: et praksiskrav med 0 påkrevde minutter gir 0/0 = NaN, og
  // Math.min(100, NaN) er NaN — da havner «NaN %» i teksten, i aria-valuenow
  // og i bredden på fyllet.
  const progress = clampPercentage(
    (practice.totalMinutes / practice.requiredMinutes) * 100,
  );
  const canLog =
    practice.status === null || practice.status === "revision_required";
  const latestSubmission = practice.submissions[0];
  const latestFeedback = latestSubmission?.events.find((event) => event.reason);
  const notice = noticeCopy(query.notice);
  const attestorsByEntry = await loadAttestorsByEntry(
    client,
    practice.entries.map((entry) => entry.id),
  );

  return (
    <main className={styles.page} id="main-content" tabIndex={-1}>
      <header className={styles.hero}>
        <div>
          <h1>Praksis</h1>
        </div>
      </header>

      {practice.status ? (
        <section className={styles.statusCard} data-status={practice.status}>
          <div>
            <h2>
              {practice.status === "submitted"
                ? "Til godkjenning"
                : practice.status === "revision_required"
                  ? "Må utbedres"
                  : "Godkjent"}
            </h2>
            {practice.status === "revision_required" &&
            latestFeedback?.reason ? (
              <p>{latestFeedback.reason}</p>
            ) : null}
          </div>
        </section>
      ) : null}

      {notice ? (
        <p
          className={styles.notice}
          data-success={
            query.notice === "entry-added" || query.notice === "submitted"
              ? true
              : undefined
          }
          role={
            query.notice === "entry-added" || query.notice === "submitted"
              ? "status"
              : "alert"
          }
        >
          {notice}
        </p>
      ) : null}

      <section className={styles.progressCard} aria-label="Fremdrift">
        <div className={styles.progressHeading}>
          <h2>
            {Number.isInteger(totalHours) ? totalHours : totalHours.toFixed(1)}{" "}
            av {requiredHours} timer
          </h2>
        </div>
        <div
          aria-label={`${progress} prosent av praksiskravet registrert`}
          aria-valuemax={100}
          aria-valuemin={0}
          aria-valuenow={progress}
          className="nivaa-progress__track"
          role="progressbar"
        >
          <span style={{ width: `${progress}%` }} />
        </div>
        <dl className={styles.totals}>
          <div>
            <dt>Gjennomføring</dt>
            <dd>{formatDuration(practice.deliveryMinutes)}</dd>
          </div>
          <div>
            <dt>Planlegging</dt>
            <dd>
              {formatDuration(practice.planningMinutes)} av maks{" "}
              {formatDuration(practice.maxPlanningMinutes)}
            </dd>
          </div>
        </dl>
      </section>

      <div className={styles.layout}>
        <div className={styles.mainColumn}>
          {canLog ? (
            <section className={styles.formCard}>
              <h2>Før økt</h2>
              <form
                action={addPracticeEntryAction}
                className={styles.entryForm}
              >
                <input
                  name="activityId"
                  type="hidden"
                  value={practice.activityId}
                />
                <input
                  name="enrollmentId"
                  type="hidden"
                  value={practice.enrollmentId}
                />
                {/* Kursvalget må overleve server-actionen; ellers lander
                    redirecten på et annet kurs enn studenten sto i. */}
                <input
                  name="courseRunId"
                  type="hidden"
                  value={learningPath.courseRunId}
                />
                <input
                  name="idempotencyKey"
                  type="hidden"
                  value={randomUUID()}
                />
                <label>
                  <span>Dato</span>
                  <input name="occurredOn" required type="date" />
                </label>
                <label>
                  <span>Type praksis</span>
                  <select name="category" required>
                    <option value="delivery">Gjennomføring</option>
                    <option value="planning">Planlegging</option>
                  </select>
                </label>
                <div className={styles.durationFields}>
                  <label>
                    <span>Timer</span>
                    <input min="0" name="hours" required type="number" />
                  </label>
                  <label>
                    <span>Minutter</span>
                    <input
                      defaultValue="0"
                      max="59"
                      min="0"
                      name="minutePart"
                      required
                      type="number"
                    />
                  </label>
                </div>
                <label className={styles.descriptionField}>
                  <span>Beskrivelse</span>
                  <textarea
                    maxLength={2000}
                    name="description"

                    required
                    rows={4}
                  />
                </label>
                <button
                  className="nivaa-button nivaa-button--secondary"
                  type="submit"
                >
                  Lagre
                </button>
              </form>
            </section>
          ) : null}

          <section className={styles.entriesCard}>
            <div className={styles.sectionHeading}>
              <h2>Økter</h2>
              <span>{practice.entries.length}</span>
            </div>
            {practice.entries.length === 0 ? (
              <p>Ingen økter ennå.</p>
            ) : (
              <ol>
                {practice.entries.map((entry) => (
                  <li key={entry.id}>
                    <span className={styles.entryDate}>
                      {dateFormatter.format(
                        new Date(`${entry.occurredOn}T12:00:00Z`),
                      )}
                    </span>
                    <span>
                      <strong>{entry.description}</strong>
                      <small>
                        {entry.category === "planning"
                          ? "Planlegging"
                          : "Gjennomføring"}
                      </small>
                    </span>
                    <strong>{formatDuration(entry.minutes)}</strong>
                    <PracticeAttestors
                      attestors={attestorsByEntry.get(entry.id) ?? []}
                      courseRunId={practice.courseRunId}
                      enrollmentId={practice.enrollmentId}
                      practiceEntryId={entry.id}
                    />
                  </li>
                ))}
              </ol>
            )}
          </section>
        </div>

        <aside className={styles.submitCard}>
          <h2>Send praksisen</h2>
          {canLog ? (
            <form action={submitPracticeAction}>
              <input
                name="activityId"
                type="hidden"
                value={practice.activityId}
              />
              <input
                name="enrollmentId"
                type="hidden"
                value={practice.enrollmentId}
              />
              <input
                name="courseRunId"
                type="hidden"
                value={learningPath.courseRunId}
              />
              <button
                className="nivaa-button nivaa-button--primary"
                disabled={!practice.canSubmit}
                type="submit"
              >
                Send
              </button>
              {!practice.canSubmit ? (
                <small>
                  {formatDuration(
                    Math.max(
                      0,
                      practice.requiredMinutes - practice.totalMinutes,
                    ),
                  )}{" "}
                  igjen
                </small>
              ) : null}
            </form>
          ) : (
            <p className={styles.lockedMessage}>
              Timelisten er låst mens den er til vurdering.
            </p>
          )}
        </aside>
      </div>
    </main>
  );
}
