import Link from "next/link";

import { BackIcon } from "@/features/learning/icons";
import { notFound } from "next/navigation";

import { requireTeacherRunScope } from "@/features/access/teacher-course";
import { withTeacherScope } from "@/features/access/teacher-scope";

import { loadAttestorsByEntry } from "@/features/practice/attestor-data";
import { loadTeacherPractice } from "@/features/practice/teacher-data";
import { createSupabaseServerClient } from "@/lib/supabase/server";

import styles from "../../teacher.module.css";
import { reviewPracticeAction } from "./actions";
import { Status } from "@/components/ui/Status";
import { pageTitle } from "@/lib/brand";

export const metadata = {
  title: pageTitle("Vurder praksis"),
};

export const dynamic = "force-dynamic";

type PageProps = Readonly<{
  params: Promise<{ submissionId: string }>;
  searchParams: Promise<Record<string, string | undefined>>;
}>;

const dateFormatter = new Intl.DateTimeFormat("nb-NO", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "Europe/Oslo",
});

const dayFormatter = new Intl.DateTimeFormat("nb-NO", {
  dateStyle: "medium",
  timeZone: "Europe/Oslo",
});

function formatDuration(minutes: number): string {
  const hours = Math.floor(minutes / 60);
  const remainder = minutes % 60;
  return remainder === 0 ? `${hours} t` : `${hours} t ${remainder} min`;
}

function statusLabel(status: string): string {
  if (status === "approved_manual") return "Godkjent manuelt";
  if (status === "approved_auto") return "Automatisk godkjent";
  if (status === "revision_required") return "Må utbedres";
  return "Venter på oppfølging";
}

export default async function TeacherPracticePage({
  params,
  searchParams,
}: PageProps) {
  const [{ submissionId }, query] = await Promise.all([params, searchParams]);
  const client = await createSupabaseServerClient();
  const practice = await loadTeacherPractice(client, submissionId);
  if (!practice) notFound();
  await requireTeacherRunScope(
    client,
    `/teacher/practice/${submissionId}`,
    query,
    practice.courseRunId,
  );

  const attestorsByEntry = await loadAttestorsByEntry(
    client,
    practice.entries.map((entry) => entry.id),
  );

  const canApprove =
    practice.status === "submitted" &&
    practice.approvalMode === "manual_review";
  const canRequestRevision = practice.status === "submitted";
  const canSpotCheck =
    practice.status === "approved_auto" ||
    practice.status === "approved_manual";

  return (
    <main className={styles.page} id="main-content" tabIndex={-1}>
      <Link
        className={styles.backLink}
        href={withTeacherScope("/teacher/practice", practice.courseRunId)}
      >
        <BackIcon />
        Praksis
      </Link>

      <header className={styles.detailHero}>
        <div>
          <h1>
            <Link
              href={withTeacherScope(
                `/teacher/participants/${practice.enrollmentId}`,
                practice.courseRunId,
              )}
            >
              {practice.studentName}
            </Link>
          </h1>
        </div>
        <span className={styles.detailStatus}>
          <Status
            live
            tone={
              practice.status === "revision_required"
                ? "warning"
                : practice.status.startsWith("approved")
                  ? "success"
                  : "info"
            }
          >
            {statusLabel(practice.status)}
          </Status>
        </span>
      </header>

      {query.notice === "error" ? (
        <p className={styles.notice} role="alert">
          Vurderingen kunne ikke lagres. Kontroller kommentaren og prøv igjen.
        </p>
      ) : null}

      <div className={styles.detailLayout}>
        <div className={styles.detailMain}>
          <section className={styles.versions}>
            <div className={styles.sectionHeading}>
              <div>
                <h2>{practice.activityTitle}</h2>
              </div>
              <span>{formatDuration(practice.totalMinutes)} </span>
            </div>
            <ol>
              {practice.entries.map((entry) => (
                <li key={entry.id}>
                  <div>
                    <strong>{entry.description}</strong>
                    <span>
                      {entry.category === "planning"
                        ? "Planlegging"
                        : "Gjennomføring"}{" "}
                      · {formatDuration(entry.minutes)}
                    </span>
                    <time dateTime={entry.occurredOn}>
                      {dayFormatter.format(
                        new Date(`${entry.occurredOn}T12:00:00Z`),
                      )}
                    </time>
                    {/* SIV-03: læreren skal kunne kontakte den som bekrefter
                        økta, uten å be studenten om kontaktinfo i en melding. */}
                    {(attestorsByEntry.get(entry.id) ?? []).length > 0 ? (
                      <ul className={styles.attestors}>
                        {(attestorsByEntry.get(entry.id) ?? []).map(
                          (attestor) => (
                            <li key={attestor.id}>
                              <strong>{attestor.fullName}</strong>
                              <a href={`tel:${attestor.mobile}`}>
                                {attestor.mobile}
                              </a>
                              <a href={`mailto:${attestor.email}`}>
                                {attestor.email}
                              </a>
                            </li>
                          ),
                        )}
                      </ul>
                    ) : (
                      <p className={styles.noAttestors}>Ingen attestant</p>
                    )}
                  </div>
                </li>
              ))}
            </ol>
          </section>

          <section className={styles.reviewHistory}>
            <h2>Hendelser</h2>
            <ol>
              {practice.events.map((event) => (
                <li key={event.id}>
                  <strong>{statusLabel(event.type)}</strong>
                  {event.reason ? <p>{event.reason}</p> : null}
                  <time dateTime={event.occurredAt}>
                    {dateFormatter.format(new Date(event.occurredAt))}
                  </time>
                </li>
              ))}
            </ol>
          </section>
        </div>

        <aside className={styles.reviewPanel}>
          <h2>Vurdering</h2>
          <p className={styles.deadlineText}>
            Planlegging: {formatDuration(practice.planningMinutes)} · Praksis:{" "}
            {formatDuration(practice.totalMinutes - practice.planningMinutes)}
          </p>

          {canApprove || canRequestRevision || canSpotCheck ? (
            <form action={reviewPracticeAction} className={styles.reviewForm}>
              <input
                name="submissionId"
                type="hidden"
                value={practice.submissionId}
              />
              <label>
                <span>Kommentar</span>
                <textarea maxLength={4000} name="comment" required rows={6} />
              </label>
              <div className={styles.reviewActions}>
                {canApprove ? (
                  <button
                    className="nivaa-button nivaa-button--primary"
                    name="intent"
                    type="submit"
                    value="approve"
                  >
                    Godkjenn
                  </button>
                ) : null}
                {canRequestRevision ? (
                  <button
                    className="nivaa-button nivaa-button--secondary"
                    name="intent"
                    type="submit"
                    value="request_revision"
                  >
                    Send tilbake
                  </button>
                ) : null}
                {canSpotCheck ? (
                  <button
                    className="nivaa-button nivaa-button--secondary"
                    name="intent"
                    type="submit"
                    value="spot_check_revoke"
                  >
                    Underkjenn
                  </button>
                ) : null}
              </div>
            </form>
          ) : (
            <p className={styles.closedReview}>Venter på ny versjon.</p>
          )}
        </aside>
      </div>
    </main>
  );
}
