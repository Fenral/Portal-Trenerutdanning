import { TextField, TextareaField } from "@/components/ui/Field";
import { Notice } from "@/components/ui/Notice";
import Link from "next/link";
import { notFound } from "next/navigation";

import { ConsumeNotice } from "@/components/ui/ConsumeNotice";
import { isAdministrator } from "@/features/access/require-administrator";
import { loadEnrollmentAttempts } from "@/features/assessment/attempts";
import { BackIcon } from "@/features/learning/icons";
import { loadAttestorsByEntry } from "@/features/practice/attestor-data";
import { loadPracticeRosterItem } from "@/features/practice/plan-data";
import { summarizePlan } from "@/features/practice/plan-model";
import { PracticeReport } from "@/features/practice/PracticeReport";
import reportStyles from "@/features/practice/PracticeReport.module.css";
import styles from "@/features/practice/PracticePlan.module.css";
import { practiceStage } from "@/features/practice/supervisor-link";
import { SupervisorPanel } from "@/features/practice/SupervisorPanel";
import { pageTitle } from "@/lib/brand";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";

import { reopenAttemptAction } from "../../eksamen/actions";
import { decidePracticeAction } from "./actions";

export const dynamic = "force-dynamic";

export const metadata = {
  title: pageTitle("Praksisrapport"),
};

const notices: Readonly<Record<string, { text: string; ok: boolean }>> = {
  godkjent: { text: "Praksisen er godkjent.", ok: true },
  underkjent: {
    text: "Praksisen er ikke godkjent. Deltakeren kan føre videre.",
    ok: true,
  },
  kommentar: { text: "Skriv en begrunnelse når du underkjenner.", ok: false },
  mangler: {
    text: "Praksisen er ikke ferdig ført, og kan ikke godkjennes ennå.",
    ok: false,
  },
  ekstra: { text: "Et ekstra forsøk er åpnet.", ok: true },
  "forsok-dato": { text: "Velg en dato fram i tid.", ok: false },
  "forsok-feil": {
    text: "Forsøket ble ikke åpnet. Last siden på nytt og prøv igjen.",
    ok: false,
  },
  feil: { text: "Svaret ble ikke lagret. Prøv igjen.", ok: false },
};

type PageProps = Readonly<{
  params: Promise<{ courseRunId: string; enrollmentId: string }>;
  searchParams: Promise<{ notice?: string }>;
}>;

/** Praksisrapporten for administrator, som kan godkjenne og underkjenne. */
export default async function AdminPracticeReportPage({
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

  const [course, item] = await Promise.all([
    admin
      .from("course_runs")
      .select("title")
      .eq("id", courseRunId)
      .maybeSingle(),
    loadPracticeRosterItem(client, courseRunId, enrollmentId),
  ]);
  if (!item) notFound();

  const { plan, status } = item;
  const [attempts, attestorsByEntry] = await Promise.all([
    loadEnrollmentAttempts(client, [plan.enrollmentId]),
    loadAttestorsByEntry(
      client,
      plan.entries.map((entry) => entry.id),
    ),
  ]);
  const attempt = attempts.find(plan.enrollmentId, plan.activityId);
  const { readyToSubmit } = summarizePlan(plan);
  const stage = practiceStage({
    submissionStatus: plan.submissionStatus,
    signoffPending: status.signoffPending,
    ready: readyToSubmit,
  });
  const waiting = stage === "with_mentor" || stage === "waiting_admin";
  const canApprove = waiting || (stage !== "approved" && readyToSubmit);
  const canDecline = waiting || stage === "approved";
  const notice = query.notice ? notices[query.notice] : undefined;

  return (
    <main className={styles.page} id="main-content" tabIndex={-1}>
      <Link
        className="nivaa-text-link"
        href={`/admin/courses/${courseRunId}/praksis`}
      >
        <BackIcon />
        Praksis
      </Link>
      <PracticeReport
        adminDecision={
          canApprove || canDecline ? (
            <details
              className={reportStyles.adminDecision}
              open={notice?.ok === false || undefined}
            >
              <summary>
                {stage === "approved" ? "Sett tilbake" : "Avgjør selv"}
              </summary>
              <form
                action={decidePracticeAction}
                className={reportStyles.decision}
              >
                <input name="courseRunId" type="hidden" value={courseRunId} />
                <input
                  name="enrollmentId"
                  type="hidden"
                  value={plan.enrollmentId}
                />
                <input
                  name="activityId"
                  type="hidden"
                  value={plan.activityId}
                />
                <TextareaField
                  label="Kommentar"
                  maxLength={4000}
                  name="comment"
                />
                <div className={reportStyles.decisionActions}>
                  {canApprove ? (
                    <button
                      className="ds-button"
                      data-variant="primary"
                      name="intent"
                      type="submit"
                      value="approve"
                    >
                      Godkjenn
                    </button>
                  ) : null}
                  {canDecline ? (
                    <button
                      className="ds-button"
                      data-variant="secondary"
                      name="intent"
                      type="submit"
                      value="decline"
                    >
                      Underkjenn
                    </button>
                  ) : null}
                </div>
              </form>
            </details>
          ) : null
        }
        attempt={attempt}
        attestorsByEntry={attestorsByEntry}
        courseLabel={(course.data?.title as string | undefined) ?? null}
        mentorPanel={
          <>
            <SupervisorPanel
              activityId={plan.activityId}
              canReplace
              enrollmentId={plan.enrollmentId}
              mentor={status.mentor}
              signoffPending={status.signoffPending}
            />
            {attempt?.exhausted ? (
              <details className={reportStyles.adminDecision}>
                <summary>Ekstra forsøk</summary>
                <form
                  action={reopenAttemptAction}
                  className={reportStyles.decision}
                >
                  <input name="from" type="hidden" value="praksis" />
                  <input name="kind" type="hidden" value="extra" />
                  <input name="courseRunId" type="hidden" value={courseRunId} />
                  <input
                    name="enrollmentId"
                    type="hidden"
                    value={plan.enrollmentId}
                  />
                  <input
                    name="activityId"
                    type="hidden"
                    value={plan.activityId}
                  />
                  <TextField
                    label="Ny frist"
                    name="deadline"
                    required
                    type="date"
                  />
                  <div className={reportStyles.decisionActions}>
                    <button
                      className="ds-button"
                      data-variant="primary"
                      type="submit"
                    >
                      Åpne
                    </button>
                  </div>
                </form>
              </details>
            ) : null}
          </>
        }
        notice={
          notice ? (
            <>
              <Notice tone={notice.ok ? "success" : "danger"}>
                {notice.text}
              </Notice>
              <ConsumeNotice />
            </>
          ) : null
        }
        plan={plan}
        status={status}
      />
    </main>
  );
}
