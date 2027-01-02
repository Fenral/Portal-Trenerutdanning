import { SelectField, TextField, TextareaField } from "@/components/ui/Field";
import { notFound } from "next/navigation";

import styles from "@/app/teacher/teacher.module.css";
import { isAdministrator } from "@/features/access/require-administrator";
import {
  submissionDateFormatter,
  SubmissionView,
} from "@/features/assessment/assignments/SubmissionView";
import { loadTeacherAssignment } from "@/features/assessment/assignments/teacher-data";
import { pageTitle } from "@/lib/brand";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";

import { reviewAssignmentAction } from "./actions";

export const metadata = {
  title: pageTitle("Vurder eksamen"),
};

export const dynamic = "force-dynamic";

/** Samme skala som `review_assignment_submission` godtar for `grade`. */
const LETTER_GRADES = ["A", "B", "C", "D", "E", "F"] as const;

type PageProps = Readonly<{
  params: Promise<{ courseRunId: string; submissionId: string }>;
  searchParams: Promise<{ notice?: string }>;
}>;

export default async function AdminSubmissionPage({
  params,
  searchParams,
}: PageProps) {
  const [{ courseRunId, submissionId }, query, client] = await Promise.all([
    params,
    searchParams,
    createSupabaseServerClient(),
  ]);
  const {
    data: { user },
  } = await client.auth.getUser();
  if (!user || !(await isAdministrator(user.id, createSupabaseAdminClient()))) {
    notFound();
  }
  const assignment = await loadTeacherAssignment(client, submissionId);
  if (!assignment || assignment.courseRunId !== courseRunId) notFound();
  const { attempt } = assignment;
  const nextDeadline = attempt.deadlines[attempt.attempt] ?? null;
  const path = `/admin/courses/${courseRunId}`;

  return (
    <SubmissionView
      assignment={assignment}
      backHref={`${path}/eksamen`}
      backLabel="Eksamen"
      notice={query.notice}
      participantHref={`${path}/frister?deltaker=${assignment.enrollmentId}`}
      reviewForm={
        <form action={reviewAssignmentAction} className={styles.reviewForm}>
          <input name="courseRunId" type="hidden" value={courseRunId} />
          <input
            name="submissionId"
            type="hidden"
            value={assignment.submissionId}
          />
          <TextareaField
            label="Tilbakemelding"
            maxLength={4000}
            name="comment"
            required
            rows={6}
          />
          {nextDeadline ? (
            <details className={styles.deadlineFields}>
              <summary>
                Neste forsøk{" "}
                {submissionDateFormatter.format(new Date(nextDeadline))}
              </summary>
              <TextField
                label="Ny frist"
                name="newDeadline"
                type="datetime-local"
              />
              <TextField
                label="Begrunnelse"
                maxLength={1000}
                name="deadlineReason"
              />
            </details>
          ) : (
            <p className={styles.deadlineText}>Dette er siste forsøk.</p>
          )}
          {assignment.assessmentScale === "letter" ? (
            <SelectField label="Karakter" defaultValue="" name="grade" required>
              <option disabled value="">
                Velg
              </option>
              {LETTER_GRADES.map((grade) => (
                <option key={grade} value={grade}>
                  {grade}
                </option>
              ))}
            </SelectField>
          ) : null}
          <div className={styles.reviewActions}>
            <button
              className="ds-button"
              data-variant="secondary"
              name="intent"
              type="submit"
              value="request_revision"
            >
              Ikke bestått
            </button>
            {/* En bokstavkarakter kan ikke «godkjennes»: RPC-en godtar
                    kun `approve` på pass_fail-skalaen. Uten karakterknappen
                    ble en letter-innlevering stående i «Sendt til vurdering»
                    for alltid, og læreren fikk bare «kunne ikke registreres». */}
            <button
              className="ds-button"
              data-variant="primary"
              name="intent"
              type="submit"
              value={
                assignment.assessmentScale === "letter" ? "grade" : "approve"
              }
            >
              {assignment.assessmentScale === "letter" ? "Lagre" : "Bestått"}
            </button>
          </div>
        </form>
      }
    />
  );
}
