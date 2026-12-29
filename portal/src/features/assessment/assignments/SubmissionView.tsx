import Link from "next/link";
import type { ReactNode } from "react";

import styles from "@/app/teacher/teacher.module.css";
import { Status } from "@/components/ui/Status";
import { attemptLabel } from "@/features/assessment/attempts";
import { BackIcon } from "@/features/learning/icons";

import { AttachmentPreview } from "./AttachmentPreview";
import { describeReviewDecision } from "./review-decision";
import type { TeacherAssignmentView } from "./teacher-data";

export const submissionDateFormatter = new Intl.DateTimeFormat("nb-NO", {
  dateStyle: "long",
  timeStyle: "short",
  timeZone: "Europe/Oslo",
});

function statusLabel(status: string): string {
  if (status === "revision_required") return "Ikke bestått";
  if (status === "approved") return "Bestått";
  if (status === "graded") return "Vurdert";
  return "Til vurdering";
}

/**
 * Det deltakeren har levert, med versjoner og vurderinger. Kurslæreren leser;
 * administrator får skjemaet i `reviewForm`.
 */
export function SubmissionView({
  assignment,
  backHref,
  backLabel,
  notice,
  participantHref,
  reviewForm,
}: Readonly<{
  assignment: TeacherAssignmentView;
  backHref: string;
  backLabel: string;
  notice?: string;
  participantHref: string;
  reviewForm?: ReactNode;
}>) {
  const { attempt } = assignment;

  return (
    <main className={styles.page} id="main-content" tabIndex={-1}>
      <Link className={styles.backLink} href={backHref}>
        <BackIcon />
        {backLabel}
      </Link>

      <header className={styles.detailHero}>
        <div>
          <h1>
            <Link href={participantHref}>{assignment.studentName}</Link>
          </h1>
          <p>{assignment.activityTitle}</p>
        </div>
        <span className={styles.detailStatus}>
          <Status
            tone={
              assignment.status === "revision_required"
                ? "error"
                : assignment.status === "approved"
                  ? "success"
                  : "info"
            }
          >
            {statusLabel(assignment.status)}
          </Status>
        </span>
      </header>

      {notice === "error" ? (
        <p className={styles.notice} role="alert">
          Vurderingen kunne ikke lagres. Kontroller feltene og prøv igjen.
        </p>
      ) : null}

      {/* LÆR-05: læreren er flyttet hit automatisk, og skal vite hvorfor. */}
      {notice === "neste" ? (
        <p className={styles.notice} data-ok="true" role="status">
          Lagret. Dette er neste i køen.
        </p>
      ) : null}

      <div className={styles.detailLayout}>
        <div className={styles.detailMain}>
          <section className={styles.versions}>
            <div className={styles.sectionHeading}>
              <h2>Innlevert</h2>
            </div>
            <ol>
              {/* Versjonene kommer nyeste først; bare den har åpen
                  forhåndsvisning, eldre versjoner åpnes ved behov. */}
              {assignment.versions.map((version, versionIndex) => (
                <li key={version.id}>
                  <div>
                    <strong>Versjon {version.versionNumber}</strong>
                    <time dateTime={version.submittedAt}>
                      {submissionDateFormatter.format(
                        new Date(version.submittedAt),
                      )}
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
              <h2>Tidligere vurderinger</h2>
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
                        {submissionDateFormatter.format(
                          new Date(review.reviewedAt),
                        )}
                      </time>
                    </li>
                  );
                })}
              </ol>
            </section>
          ) : null}
        </div>

        <aside className={styles.reviewPanel}>
          <h2>Vurdering</h2>
          <p className={styles.deadlineText}>
            {attemptLabel(attempt)} · frist{" "}
            {submissionDateFormatter.format(new Date(attempt.deadline))}
          </p>

          {reviewForm && assignment.status === "submitted" ? (
            reviewForm
          ) : (
            <p className={styles.closedReview}>
              {assignment.status === "submitted"
                ? "Venter på vurdering."
                : assignment.status === "revision_required"
                  ? attempt.exhausted
                    ? "Alle forsøkene er brukt."
                    : "Venter på ny versjon."
                  : "Ferdig vurdert."}
            </p>
          )}
        </aside>
      </div>
    </main>
  );
}
