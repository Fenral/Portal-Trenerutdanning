import Link from "next/link";

import { BackIcon } from "@/features/learning/icons";
import { notFound } from "next/navigation";

import { requireTeacherRunScope } from "@/features/access/teacher-course";
import { withTeacherScope } from "@/features/access/teacher-scope";

import { loadEnrollmentAttempts } from "@/features/assessment/attempts";
import { loadAttestorsByEntry } from "@/features/practice/attestor-data";
import { loadPracticePlanForStaff } from "@/features/practice/plan-data";
import type { PracticePlan } from "@/features/practice/plan-model";
import { PracticeReport } from "@/features/practice/PracticeReport";
import { SupervisorPanel } from "@/features/practice/SupervisorPanel";
import { loadSupervisorStatus } from "@/features/practice/supervisor-status";
import styles from "@/features/practice/PracticePlan.module.css";
import { pageTitle } from "@/lib/brand";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const metadata = {
  title: pageTitle("Praksisrapport"),
};

export const dynamic = "force-dynamic";

type PageProps = Readonly<{
  params: Promise<{ enrollmentId: string; activityId: string }>;
  searchParams: Promise<Record<string, string | undefined>>;
}>;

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
  const [{ data: run }, status, attempts, attestorsByEntry] = await Promise.all(
    [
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
      loadAttestorsByEntry(
        client,
        plan.entries.map((entry) => entry.id),
      ),
    ],
  );

  return (
    <main className={styles.page} id="main-content" tabIndex={-1}>
      <Link
        className="nivaa-text-link"
        href={withTeacherScope("/teacher/practice", plan.courseRunId)}
      >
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
        attestorsByEntry={attestorsByEntry}
        mentorPanel={
          <SupervisorPanel
            activityId={plan.activityId}
            canReplace
            enrollmentId={plan.enrollmentId}
            mentor={status.mentor}
            signoffPending={status.signoffPending}
          />
        }
        plan={plan}
        status={status}
      />
    </main>
  );
}
