import Link from "next/link";

import { DUPLICATE_THRESHOLD } from "@/features/people/duplicate-score";
import type { AdminDashboardData } from "@/features/reporting/admin-dashboard-query";
import { reportDefinitions } from "@/features/reporting/definitions";

import { markAdminTaskHandledAction } from "./actions";
import styles from "./page.module.css";

const dateFormatter = new Intl.DateTimeFormat("nb-NO", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "Europe/Oslo",
});

/** Driftsoversikten som dashbord. Ren visning; data hentes i page.tsx. */
export function AdminOverview({
  dashboard,
  notice,
}: Readonly<{
  dashboard: AdminDashboardData;
  notice?: Readonly<{ text: string; ok: boolean }>;
}>) {
  const actionCount =
    dashboard.invoiceTasks.length +
    dashboard.incidents.length +
    (dashboard.duplicateSuggestionCount > 0 ? 1 : 0);

  const activeRunCount = dashboard.portfolio.reduce(
    (sum, level) => sum + level.activeRunCount,
    0,
  );
  const activeParticipantCount = dashboard.portfolio.reduce(
    (sum, level) => sum + level.activeParticipantCount,
    0,
  );

  return (
    <main className={styles.page} id="main-content" tabIndex={-1}>
      <header className={styles.hero}>
        <div>
          <p className={styles.eyebrow}>Administrator · drift</p>
          <h1>Driftsoversikt</h1>
        </div>
        <p
          className={styles.heroStatus}
          data-alert={actionCount > 0 || undefined}
        >
          {actionCount === 0
            ? "Ingenting krever handling nå"
            : `${actionCount} ${actionCount === 1 ? "punkt" : "punkter"} krever handling`}
        </p>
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

      <section aria-label="Nøkkeltall" className={styles.kpis}>
        <dl className={styles.kpiList}>
          <div className={styles.kpi} data-alert={actionCount > 0 || undefined}>
            <dt>Krever handling</dt>
            <dd>{actionCount}</dd>
          </div>
          <div className={styles.kpi}>
            <dt>Aktive kurs</dt>
            <dd>{activeRunCount}</dd>
          </div>
          <div className={styles.kpi}>
            <dt>Aktive deltakere</dt>
            <dd>{activeParticipantCount}</dd>
          </div>
          <div
            className={styles.kpi}
            data-alert={dashboard.incidents.length > 0 || undefined}
          >
            <dt>Varslingshendelser</dt>
            <dd>{dashboard.incidents.length}</dd>
          </div>
          <div
            className={styles.kpi}
            data-alert={dashboard.duplicateSuggestionCount > 0 || undefined}
          >
            <dt>Duplikatforslag</dt>
            <dd>{dashboard.duplicateSuggestionCount}</dd>
          </div>
        </dl>
      </section>

      <div className={styles.grid}>
        <section
          aria-labelledby="tasks-title"
          className={`${styles.card} ${styles.tasksCard}`}
        >
          <div className={styles.cardHead}>
            <h2 id="tasks-title">
              <span aria-hidden="true">⚠</span> Ungdomsdriven-fakturering
            </h2>
            <span className={styles.count}>
              {dashboard.invoiceTasks.length}
            </span>
          </div>
          <p className={styles.sectionHint}>
            Valgte Ungdomsdriven uten å møte. Faktureres i Checkin — portalen
            fakturerer aldri. Marker håndtert når fakturaen er sendt.
          </p>
          {dashboard.invoiceTasks.length === 0 ? (
            <p className={styles.empty}>Ingen åpne Ungdomsdriven-oppgaver.</p>
          ) : (
            <ul className={styles.taskList}>
              {dashboard.invoiceTasks.map((task, index) => (
                <li className={styles.task} key={task.id}>
                  <div>
                    <strong>{task.participantName}</strong>
                    <small>
                      {task.courseTitle} · opprettet{" "}
                      {dateFormatter.format(new Date(task.createdAt))}
                    </small>
                  </div>
                  <form action={markAdminTaskHandledAction}>
                    <input name="taskId" type="hidden" value={task.id} />
                    {/* Sidens ene primærknapp: eldste (mest hastende) oppgave. */}
                    <button
                      className={`nivaa-button ${styles.taskButton} ${index === 0 ? "nivaa-button--primary" : "nivaa-button--secondary"}`}
                      type="submit"
                    >
                      Marker håndtert
                    </button>
                  </form>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section
          aria-labelledby="portfolio-title"
          className={`${styles.card} ${styles.portfolioCard}`}
        >
          <div className={styles.cardHead}>
            <h2 id="portfolio-title">Kursportefølje</h2>
            <Link className={styles.inlineLink} href="/admin/courses">
              Alle kurs
            </Link>
          </div>
          <table className={styles.portfolioTable}>
            <thead>
              <tr>
                <th scope="col">Trinn</th>
                <th scope="col">Kurs</th>
                <th scope="col">Deltakere</th>
                <th scope="col">Kullsnitt</th>
              </tr>
            </thead>
            <tbody>
              {dashboard.portfolio.map((level) => (
                <tr key={level.level}>
                  <th scope="row">{level.templateTitle}</th>
                  <td>{level.activeRunCount}</td>
                  <td>{level.activeParticipantCount}</td>
                  <td>
                    {level.cohortAverageProgress === null ? (
                      <span className={styles.muted}>–</span>
                    ) : (
                      <span className={styles.progressCell}>
                        <span
                          aria-hidden="true"
                          className={styles.progressBar}
                          style={{
                            ["--progress" as string]: `${level.cohortAverageProgress}%`,
                          }}
                        />
                        {level.cohortAverageProgress} %
                      </span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className={styles.tableFootnote}>
            Kullsnitt = «{reportDefinitions.course_progress.label}» (v
            {reportDefinitions.course_progress.formulaVersion}), ekskl.
            deltakere som har trukket seg.
          </p>
        </section>

        <section aria-labelledby="incidents-title" className={styles.card}>
          <div className={styles.cardHead}>
            <h2 id="incidents-title">Varslingshendelser</h2>
            <span className={styles.count}>{dashboard.incidents.length}</span>
          </div>
          {dashboard.incidents.length === 0 ? (
            <p className={styles.empty}>
              Ingen åpne. Utsendinger som feiler etter siste forsøk havner her.
            </p>
          ) : (
            <ul className={styles.incidentList}>
              {dashboard.incidents.map((incident) => (
                <li key={incident.id}>
                  <strong>{incident.lastErrorCode ?? "Ukjent feilkode"}</strong>
                  <small>
                    Feilet {dateFormatter.format(new Date(incident.createdAt))}{" "}
                    · følges opp mot e-postleverandøren
                  </small>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section aria-labelledby="duplicates-title" className={styles.card}>
          <div className={styles.cardHead}>
            <h2 id="duplicates-title">Duplikatforslag</h2>
            <span className={styles.count}>
              {dashboard.duplicateSuggestionCount}
            </span>
          </div>
          <p className={styles.empty}>
            {dashboard.duplicateSuggestionCount === 0
              ? "Ingen over terskelen nå."
              : `${dashboard.duplicateSuggestionCount} profilpar har score ≥ ${DUPLICATE_THRESHOLD}.`}
          </p>
          <Link className={styles.inlineLink} href="/admin/people/duplicates">
            Gå til duplikatvurdering
          </Link>
        </section>

        <section aria-labelledby="system-title" className={styles.card}>
          <h2 id="system-title">Systemstatus</h2>
          <dl className={styles.statusList}>
            <div>
              <dt>Siste varselutsending</dt>
              <dd>
                {dashboard.lastNotificationDeliveredAt
                  ? dateFormatter.format(
                      new Date(dashboard.lastNotificationDeliveredAt),
                    )
                  : "Ingen ennå"}
              </dd>
            </div>
            <div>
              <dt>Åpne driftsoppgaver</dt>
              <dd>{dashboard.invoiceTasks.length}</dd>
            </div>
          </dl>
        </section>
      </div>

      <details className={styles.definitionsPanel}>
        <summary>Formeldefinisjoner</summary>
        <dl className={styles.definitions}>
          {Object.values(reportDefinitions).map((definition) => (
            <div key={definition.id}>
              <dt>{definition.label}</dt>
              <dd>{definition.formula}</dd>
            </div>
          ))}
        </dl>
      </details>
    </main>
  );
}
