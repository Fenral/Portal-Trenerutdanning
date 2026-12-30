import Link from "next/link";
import { notFound } from "next/navigation";

import { isAdministrator } from "@/features/access/require-administrator";

import { loadTeacherAssignmentQueue } from "@/features/assessment/assignments/teacher-data";
import {
  attentionRow,
  loadAdminAttention,
} from "@/features/notifications/attention";
import { loadUndeliveredEmails } from "@/features/notifications/undelivered";
import { loadAdminDashboard } from "@/features/reporting/admin-dashboard-query";
import { reportDefinitions } from "@/features/reporting/definitions";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";

import { markAdminTaskHandledAction } from "./actions";
import styles from "./page.module.css";
import { pageTitle } from "@/lib/brand";

export const metadata = {
  title: pageTitle("Oversikt"),
};

export const dynamic = "force-dynamic";

const notices: Readonly<
  Record<string, Readonly<{ text: string; ok: boolean }>>
> = {
  "task-handled": {
    text: "Oppgaven er markert som håndtert og logget i revisjonssporet.",
    ok: true,
  },
  "task-error": {
    text: "Oppgaven kunne ikke markeres som håndtert.",
    ok: false,
  },
};

const dateFormatter = new Intl.DateTimeFormat("nb-NO", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "Europe/Oslo",
});

export default async function AdminOverviewPage({
  searchParams,
}: Readonly<{ searchParams: Promise<{ notice?: string }> }>) {
  const [query, serverClient] = await Promise.all([
    searchParams,
    createSupabaseServerClient(),
  ]);
  const {
    data: { user },
  } = await serverClient.auth.getUser();
  const admin = createSupabaseAdminClient();
  if (!user || !(await isAdministrator(user.id, admin))) notFound();

  const [dashboard, undelivered, queue, attention] = await Promise.all([
    loadAdminDashboard(admin),
    loadUndeliveredEmails(serverClient),
    loadTeacherAssignmentQueue(serverClient),
    loadAdminAttention(serverClient),
  ]);
  // Én rad per kurs med eksamener som venter på vurdering.
  const examQueue = new Map<string, { title: string; count: number }>();
  for (const item of queue) {
    if (item.status !== "submitted") continue;
    const entry = examQueue.get(item.courseRunId);
    examQueue.set(item.courseRunId, {
      title: item.courseTitle,
      count: (entry?.count ?? 0) + 1,
    });
  }
  const notice = query.notice ? notices[query.notice] : undefined;
  const actionCount =
    dashboard.invoiceTasks.length +
    (undelivered.length > 0 ? 1 : 0) +
    examQueue.size +
    attention.length +
    (dashboard.duplicateSuggestionCount > 0 ? 1 : 0);

  const activeRunCount = dashboard.portfolio.reduce(
    (sum, level) => sum + level.activeRunCount,
    0,
  );
  const participantCount = dashboard.portfolio.reduce(
    (sum, level) => sum + level.activeParticipantCount,
    0,
  );

  return (
    <main className={styles.page} id="main-content" tabIndex={-1}>
      <header className={styles.hero}>
        <div>
          <h1>Oversikt</h1>
        </div>
      </header>

      {notice ? (
        <p
          className={styles.notice}
          data-ok={notice.ok || undefined}
          role={notice.ok ? "status" : "alert"}
        >
          {notice.text}
        </p>
      ) : null}

      <dl aria-label="Nøkkeltall" className={styles.kpiRow}>
        <div
          className={`nivaa-click-row ${styles.kpi}`}
          data-attention={actionCount > 0 || undefined}
        >
          <dt>Krever handling</dt>
          <dd>
            {actionCount > 0 ? (
              <a className="nivaa-click-link" href="#handling">
                {actionCount}
              </a>
            ) : (
              0
            )}
          </dd>
        </div>
        <div className={`nivaa-click-row ${styles.kpi}`}>
          <dt>Kurs</dt>
          <dd>
            <Link className="nivaa-click-link" href="/admin/courses">
              {activeRunCount}
            </Link>
          </dd>
        </div>
        <div className={`nivaa-click-row ${styles.kpi}`}>
          <dt>Deltakere</dt>
          <dd>
            <Link className="nivaa-click-link" href="/admin/deltakere">
              {participantCount}
            </Link>
          </dd>
        </div>
      </dl>

      <div className={styles.grid} id="handling">
        {[...examQueue].map(([courseRunId, entry]) => (
          <Link
            className={`nivaa-row-button ${styles.spanFull} ${styles.rowLink}`}
            href={`/admin/courses/${courseRunId}/eksamen`}
            key={courseRunId}
          >
            <strong>Eksamen til vurdering, {entry.title}</strong>
            <span>{entry.count}</span>
          </Link>
        ))}
        {attention.map((item) => {
          const row = attentionRow(item);
          return (
            <Link
              className={`nivaa-row-button ${styles.spanFull} ${styles.rowLink}`}
              href={row.href}
              key={`${item.kind}:${item.courseRunId}:${item.enrollmentId ?? ""}`}
            >
              <strong>{row.label}</strong>
              {row.count === null ? null : <span>{row.count}</span>}
            </Link>
          );
        })}
        {dashboard.invoiceTasks.length > 0 ? (
          <section
            aria-labelledby="tasks-title"
            className={`${styles.card} ${styles.spanWide}`}
          >
            <h2 id="tasks-title">Faktureres</h2>
            <ul className={styles.taskList}>
              {dashboard.invoiceTasks.map((task, index) => (
                <li className={`nivaa-click-row ${styles.task}`} key={task.id}>
                  <div>
                    <Link
                      className="nivaa-click-link"
                      href={`/admin/courses/${task.courseRunId}#deltaker-${task.enrollmentId}`}
                    >
                      <strong>{task.participantName}</strong>
                    </Link>
                    <small>{task.courseTitle}</small>
                  </div>
                  <form action={markAdminTaskHandledAction}>
                    <input name="taskId" type="hidden" value={task.id} />
                    {/* Sidens ene primærknapp: eldste (mest hastende) oppgave. */}
                    <button
                      className={`nivaa-button ${index === 0 ? "nivaa-button--primary" : "nivaa-button--secondary"} ${styles.taskButton}`}
                      type="submit"
                    >
                      Ferdig{" "}
                      <span className="nivaa-sr-only">
                        {" "}
                        med {task.participantName}
                      </span>
                    </button>
                  </form>
                </li>
              ))}
            </ul>
            <details className={styles.about}>
              <summary>Hva er dette?</summary>
              <p>
                Deltakerne under valgte Ungdomsdriven uten å møte. Send faktura
                på differansen i Checkin, og trykk «Ferdig» her.
              </p>
            </details>
          </section>
        ) : null}

        <section
          aria-labelledby="portfolio-title"
          className={`${styles.card} ${styles.spanNarrow}`}
        >
          <h2 id="portfolio-title">Nivåer</h2>
          <table className={styles.portfolioTable}>
            <thead>
              <tr>
                <th scope="col">Nivå</th>
                <th scope="col">Kurs</th>
                <th scope="col">Deltakere</th>
                <th scope="col">Fremdrift</th>
              </tr>
            </thead>
            <tbody>
              {dashboard.portfolio.map((level) => (
                <tr className="nivaa-click-row" key={level.level}>
                  <th scope="row">
                    <Link
                      className="nivaa-click-link"
                      href={`/admin/reports/trener-${level.level}`}
                    >
                      {level.templateTitle}
                    </Link>
                  </th>
                  <td>{level.activeRunCount}</td>
                  <td>{level.activeParticipantCount}</td>
                  <td>
                    {level.cohortAverageProgress === null ? (
                      "–"
                    ) : (
                      <span className={styles.progress}>
                        <span
                          aria-hidden="true"
                          className={styles.progressTrack}
                        >
                          <span
                            className={styles.progressFill}
                            style={{ width: `${level.cohortAverageProgress}%` }}
                          />
                        </span>
                        {level.cohortAverageProgress} %
                      </span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>

        {undelivered.length > 0 ? (
          <Link
            className={`nivaa-row-button ${styles.spanFull} ${styles.rowLink}`}
            href="/admin/epost"
          >
            <strong>E-post som ikke kom fram</strong>
            <span>{undelivered.length}</span>
          </Link>
        ) : null}
        {dashboard.duplicateSuggestionCount > 0 ? (
          <Link
            className={`nivaa-row-button ${styles.spanFull} ${styles.rowLink}`}
            href="/admin/people/duplicates"
          >
            <strong>Mulige duplikater</strong>
            <span>{dashboard.duplicateSuggestionCount}</span>
          </Link>
        ) : null}

        <details className={`nivaa-fold ${styles.spanFull} ${styles.fold}`}>
          <summary>
            <h2>Om tallene</h2>
          </summary>
          <dl className={styles.definitions}>
            <div>
              <dt>Siste e-post sendt</dt>
              <dd>
                {dashboard.lastNotificationDeliveredAt
                  ? dateFormatter.format(
                      new Date(dashboard.lastNotificationDeliveredAt),
                    )
                  : "Ingen ennå"}
              </dd>
            </div>
            {Object.values(reportDefinitions).map((definition) => (
              <div key={definition.id}>
                <dt>{definition.label}</dt>
                <dd>{definition.formula}</dd>
              </div>
            ))}
          </dl>
        </details>
      </div>
    </main>
  );
}
