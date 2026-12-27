import Link from "next/link";

import { BackIcon } from "@/features/learning/icons";
import { notFound } from "next/navigation";

import { requireTeacherRunScope } from "@/features/access/teacher-course";
import { withTeacherScope } from "@/features/access/teacher-scope";

import { loadEnrollmentAttempts } from "@/features/assessment/attempts";
import { loadPracticePlanForStaff } from "@/features/practice/plan-data";
import type { PracticePlan } from "@/features/practice/plan-model";
import { PracticeReport } from "@/features/practice/PracticeReport";
import { SupervisorBadge } from "@/features/practice/SupervisorBadge";
import { SupervisorPanel } from "@/features/practice/SupervisorPanel";
import { loadSupervisorStatus } from "@/features/practice/supervisor-data";
import reportStyles from "@/features/practice/PracticeReport.module.css";
import styles from "@/features/practice/PracticePlan.module.css";
import { pageTitle } from "@/lib/brand";
import { createSupabaseServerClient } from "@/lib/supabase/server";

import { reviewRequirementAction } from "./actions";

export const metadata = {
  title: pageTitle("Praksisrapport"),
};

export const dynamic = "force-dynamic";

type PageProps = Readonly<{
  params: Promise<{ enrollmentId: string; activityId: string }>;
  searchParams: Promise<Record<string, string | undefined>>;
}>;

const notices: Readonly<Record<string, { text: string; ok: boolean }>> = {
  approved: {
    text: "Kravet er godkjent. Deltakeren har fått haken.",
    ok: true,
  },
  returned: {
    text: "Kravet er sendt tilbake med tilbakemeldingen din.",
    ok: true,
  },
  comment: {
    text: "Skriv en tilbakemelding når du sender et krav tilbake.",
    ok: false,
  },
  error: { text: "Vedtaket ble ikke lagret. Prøv igjen.", ok: false },
};

export default async function TeacherPracticeReportPage({
  params,
  searchParams,
}: PageProps) {
  const [{ enrollmentId, activityId }, query, client] = await Promise.all([
    params,
    searchParams,
    createSupabaseServerClient(),
  ]);

  let plan: PracticePlan;
  try {
    plan = await loadPracticePlanForStaff(client, enrollmentId, activityId);
  } catch {
    notFound();
  }

  await requireTeacherRunScope(
    client,
    `/teacher/practice/krav/${enrollmentId}/${activityId}`,
    query,
    plan.courseRunId,
  );
  const [{ data: run }, supervisorStatus, attempts] = await Promise.all([
    client
      .from("course_runs")
      .select("title")
      .eq("id", plan.courseRunId)
      .maybeSingle(),
    loadSupervisorStatus(client, {
      enrollmentId: plan.enrollmentId,
      activityId: plan.activityId,
    }),
    loadEnrollmentAttempts(client, [plan.enrollmentId]),
  ]);
  const confirmation = supervisorStatus?.confirmation ?? null;
  const notice = query.notice ? notices[query.notice] : undefined;

  return (
    <main className={styles.page} id="main-content" tabIndex={-1}>
      <Link href={withTeacherScope("/teacher/practice", plan.courseRunId)}>
        <BackIcon />
        Praksis
      </Link>
      <PracticeReport
        attempt={attempts.find(plan.enrollmentId, plan.activityId)}
        studentHref={withTeacherScope(
          `/teacher/participants/${plan.enrollmentId}`,
          plan.courseRunId,
        )}
        courseLabel={(run?.title as string | undefined) ?? null}
        notice={
          notice ? (
            <p
              className={styles.notice}
              data-ok={notice.ok ? "true" : "false"}
              role={notice.ok ? "status" : "alert"}
            >
              {notice.text}
            </p>
          ) : null
        }
        observedEntryId={confirmation?.observedEntryId ?? null}
        plan={plan}
        supervisorNote={
          confirmation ? (
            <SupervisorBadge
              confirmation={confirmation}
              entryCount={plan.entries.length}
            />
          ) : null
        }
        supervisorSection={
          supervisorStatus ? (
            <SupervisorPanel
              activityId={plan.activityId}
              enrollmentId={plan.enrollmentId}
              entryCount={plan.entries.length}
              status={supervisorStatus}
              supervisor={plan.supervisor}
            />
          ) : null
        }
        reviewForm={(requirement) => (
          <form
            action={reviewRequirementAction}
            className={reportStyles.decision}
          >
            <input
              name="enrollmentId"
              type="hidden"
              value={plan.enrollmentId}
            />
            <input name="activityId" type="hidden" value={plan.activityId} />
            <input name="requirementId" type="hidden" value={requirement.id} />
            <label>
              Tilbakemelding
              <textarea
                aria-describedby={`hint-${requirement.id}`}
                maxLength={4000}
                name="comment"
                required
              />
            </label>
            <div className={reportStyles.decisionActions}>
              <button
                className="nivaa-button nivaa-button--primary"
                aria-label={`Godkjenn ${requirement.title.toLowerCase()}`}
                formNoValidate
                name="intent"
                type="submit"
                value="approve"
              >
                Godkjenn
              </button>
              <button
                className="nivaa-button nivaa-button--secondary"
                name="intent"
                type="submit"
                value="request_revision"
              >
                Send tilbake
              </button>
              <span
                className={reportStyles.decisionHint}
                id={`hint-${requirement.id}`}
              >
                Påkrevd ved Send tilbake
              </span>
            </div>
          </form>
        )}
      />
    </main>
  );
}
