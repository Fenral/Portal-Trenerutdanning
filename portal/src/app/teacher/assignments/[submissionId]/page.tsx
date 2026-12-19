import Link from "next/link";
import { notFound } from "next/navigation";

import { AttachmentPreview } from "@/features/assessment/assignments/AttachmentPreview";
import { requireTeacherRunScope } from "@/features/access/teacher-course";
import { withTeacherScope } from "@/features/access/teacher-scope";

import { describeReviewDecision } from "@/features/assessment/assignments/review-decision";
import { loadTeacherAssignment } from "@/features/assessment/assignments/teacher-data";
import { countLabel } from "@/lib/plural";
import { createSupabaseServerClient } from "@/lib/supabase/server";

import styles from "../../teacher.module.css";
import { reviewAssignmentAction } from "./actions";
import { Status } from "@/components/ui/Status";
import { pageTitle } from "@/lib/brand";

export const metadata = {
  title: pageTitle("Vurder innlevering"),
};

export const dynamic = "force-dynamic";

type PageProps = Readonly<{
  params: Promise<{ submissionId: string }>;
  searchParams: Promise<Record<string, string | undefined>>;
}>;

const dateFormatter = new Intl.DateTimeFormat("nb-NO", {
  dateStyle: "long",
  timeStyle: "short",
  timeZone: "Europe/Oslo",
});

/** Samme skala som `review_assignment_submission` godtar for `grade`. */
const LETTER_GRADES = ["A", "B", "C", "D", "E", "F"] as const;

function statusLabel(status: string): string {
  if (status === "revision_required") return "Må utbedres";
  if (status === "approved") return "Godkjent";
  if (status === "graded") return "Vurdert";
  return "Venter på vurdering";
}

export default async function TeacherAssignmentPage({
  params,
  searchParams,
}: PageProps) {
  const [{ submissionId }, query] = await Promise.all([params, searchParams]);
  const client = await createSupabaseServerClient();
  const assignment = await loadTeacherAssignment(client, submissionId);
  if (!assignment) notFound();
  await requireTeacherRunScope(
    client,
    `/teacher/assignments/${submissionId}`,
    query,
    assignment.courseRunId,
  );
  const canReview = assignment.status === "submitted";

  return (
    <main className={styles.page} id="main-content" tabIndex={-1}>
      <Link
        className={styles.backLink}
        href={withTeacherScope("/teacher", assignment.courseRunId)}
      >
        ← Til vurderingskøen
      </Link>

      <header className={styles.detailHero}>
        <div>
          <p className={styles.eyebrow}>{assignment.courseTitle}</p>
          <h1>{assignment.studentName}</h1>
          <p>
            {assignment.clubName} · {assignment.activityTitle}
          </p>
        </div>
        <span className={styles.detailStatus}>
          <Status
            tone={
              assignment.status === "revision_required"
                ? "warning"
                : assignment.status === "approved"
                  ? "success"
                  : "info"
            }
          >
            {statusLabel(assignment.status)}
          </Status>
        </span>
      </header>

      {query.notice === "error" ? (
        <p className={styles.notice} role="alert">
          Vurderingen kunne ikke lagres. Kontroller feltene og prøv igjen.
        </p>
      ) : null}

      {/* LÆR-05: læreren er flyttet hit automatisk, og skal vite hvorfor. */}
      {query.notice === "neste" ? (
        <p className={styles.notice} data-ok="true" role="status">
          <span aria-hidden="true">✓</span> Forrige vurdering er lagret. Dette
          er neste innlevering i køen.
        </p>
      ) : null}

      <div className={styles.detailLayout}>
        <div className={styles.detailMain}>
          <section className={styles.versions}>
            <div className={styles.sectionHeading}>
              <div>
                <p className={styles.eyebrow}>Dokumentasjon</p>
                <h2>Innleverte versjoner</h2>
              </div>
              <span>
                {countLabel(assignment.versions.length, "versjon", "versjoner")}
              </span>
            </div>
            <ol>
              {/* Versjonene kommer nyeste først; bare den har åpen
                  forhåndsvisning, eldre versjoner åpnes ved behov. */}
              {assignment.versions.map((version, versionIndex) => (
                <li key={version.id}>
                  <div>
                    <strong>Versjon {version.versionNumber}</strong>
                    <time dateTime={version.submittedAt}>
                      {dateFormatter.format(new Date(version.submittedAt))}
                    </time>
                  </div>
                  {version.note ? <p>{version.note}</p> : null}
                  {version.attachments.map((attachment) => (
                    <AttachmentPreview
                      attachment={attachment}
                      key={attachment.id}
                      open={versionIndex === 0}
                    />
                  ))}
                </li>
              ))}
            </ol>
          </section>

          {assignment.reviews.length > 0 ? (
            <section className={styles.reviewHistory}>
              <p className={styles.eyebrow}>Tidligere vurderinger</p>
              <ol>
                {assignment.reviews.map((review) => {
                  // LÆR-07: en tilbakemelding uten vedtak og versjon er ikke
                  // etterprøvbar — man ser hva som ble sagt, men ikke hva som
                  // ble bestemt eller hva det gjaldt. Uttømmende mapping
                  // (review-decision.ts) deles med studentens
                  // innleveringsliste, slik at «grade» og «reopen» aldri
                  // igjen vises som «Bedt om utbedring».
                  const decision = describeReviewDecision(
                    review.action,
                    review.scale,
                    review.resultValue,
                  );
                  return (
                    <li key={review.id}>
                      <span className={styles.reviewDecision}>
                        <Status tone={decision.tone}>{decision.label}</Status>
                        {review.versionNumber !== null ? (
                          <small>Versjon {review.versionNumber}</small>
                        ) : null}
                      </span>
                      <strong>{review.comment}</strong>
                      <time dateTime={review.reviewedAt}>
                        {dateFormatter.format(new Date(review.reviewedAt))}
                      </time>
                    </li>
                  );
                })}
              </ol>
            </section>
          ) : null}
        </div>

        <aside className={styles.reviewPanel}>
          <p className={styles.eyebrow}>Vurdering</p>
          <h2>
            {assignment.assessmentScale === "pass_fail"
              ? "Godkjent / ikke godkjent"
              : "Karakter A–F"}
          </h2>
          <p className={styles.deadlineText}>
            Frist:{" "}
            {dateFormatter.format(new Date(assignment.effectiveDeadline))}
          </p>

          {canReview ? (
            <form action={reviewAssignmentAction} className={styles.reviewForm}>
              <input
                name="submissionId"
                type="hidden"
                value={assignment.submissionId}
              />
              <label>
                <span>Tilbakemelding</span>
                <textarea maxLength={4000} name="comment" required rows={6} />
              </label>
              <div className={styles.deadlineFields}>
                <label>
                  <span>Ny frist</span>
                  <input name="newDeadline" type="datetime-local" />
                </label>
                <label>
                  <span>Begrunnelse for ny frist</span>
                  <input maxLength={1000} name="deadlineReason" type="text" />
                </label>
              </div>
              {assignment.assessmentScale === "letter" ? (
                <label>
                  <span>Karakter</span>
                  <select defaultValue="" name="grade" required>
                    <option disabled value="">
                      Velg karakter
                    </option>
                    {LETTER_GRADES.map((grade) => (
                      <option key={grade} value={grade}>
                        {grade}
                      </option>
                    ))}
                  </select>
                </label>
              ) : null}
              <div className={styles.reviewActions}>
                <button
                  className="nivaa-button nivaa-button--secondary"
                  name="intent"
                  type="submit"
                  value="request_revision"
                >
                  Be om utbedring
                </button>
                {/* En bokstavkarakter kan ikke «godkjennes»: RPC-en godtar
                    kun `approve` på pass_fail-skalaen. Uten karakterknappen
                    ble en letter-innlevering stående i «Sendt til vurdering»
                    for alltid, og læreren fikk bare «kunne ikke registreres». */}
                <button
                  className="nivaa-button nivaa-button--primary"
                  name="intent"
                  type="submit"
                  value={
                    assignment.assessmentScale === "letter"
                      ? "grade"
                      : "approve"
                  }
                >
                  {assignment.assessmentScale === "letter"
                    ? "Sett karakter"
                    : "Godkjenn"}
                </button>
              </div>
            </form>
          ) : (
            <p className={styles.closedReview}>
              {assignment.status === "revision_required"
                ? "Studenten kan nå sende inn en utbedret versjon."
                : "Denne vurderingen er avsluttet."}
            </p>
          )}
        </aside>
      </div>
    </main>
  );
}
