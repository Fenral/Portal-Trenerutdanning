import Link from "next/link";
import { notFound } from "next/navigation";

import { isAdministrator } from "@/features/access/require-administrator";
import {
  loadCoursePortfolio,
  loadParticipantCounts,
  type CourseRunView,
} from "@/features/courses/portfolio";
import { buildT1List } from "@/features/courses/t1-list";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";

import styles from "./page.module.css";
import { pageTitle } from "@/lib/brand";
import { countLabel } from "@/lib/plural";

export const metadata = {
  title: pageTitle("Kursportefølje"),
};

export const dynamic = "force-dynamic";

function CourseRow({
  cancelled,
  run,
  label,
  participantCount,
}: {
  cancelled?: boolean;
  run: Pick<CourseRunView, "id">;
  label: string;
  participantCount: number;
}) {
  return (
    <li>
      <Link
        className={`nivaa-row-button ${styles.row}`}
        href={`/admin/courses/${run.id}`}
      >
        <strong>{label}</strong>
        <span>
          {cancelled
            ? "Avlyst"
            : countLabel(participantCount, "deltaker", "deltakere")}
        </span>
        <svg aria-hidden="true" viewBox="0 0 16 16">
          <path d="m6 3.5 4.5 4.5L6 12.5" />
        </svg>
      </Link>
    </li>
  );
}

export default async function AdminCoursesPage() {
  const serverClient = await createSupabaseServerClient();
  const {
    data: { user },
  } = await serverClient.auth.getUser();
  const adminClient = createSupabaseAdminClient();

  if (!user || !(await isAdministrator(user.id, adminClient))) {
    notFound();
  }

  const [portfolio, participantCounts] = await Promise.all([
    loadCoursePortfolio(adminClient, { includeCancelled: true }),
    loadParticipantCounts(adminClient),
  ]);
  const t1Runs = portfolio.filter((run) => run.templateCode === "T1");
  const t1Rows = buildT1List(t1Runs, participantCounts, new Date());
  const annualGroups = (["T2", "T3"] as const).map((code) => ({
    code,
    runs: portfolio
      .filter((run) => run.templateCode === code)
      .sort((left, right) => right.startYear - left.startYear),
  }));

  return (
    <main className={styles.shell} id="main-content" tabIndex={-1}>
      <header className={styles.header}>
        <h1>Kurs</h1>
        <div className={styles.headerActions}>
          <Link
            className="ds-button"
            data-variant="secondary"
            href="/admin/beskjed"
          >
            Send beskjed
          </Link>
          <Link
            className="ds-button"
            data-variant="primary"
            href="/admin/courses/new"
          >
            Nytt kurs
          </Link>
        </div>
      </header>

      <section data-testid="t1-course-group">
        <h2>Trener 1</h2>
        <ol className="nivaa-row-list">
          {t1Rows.map((row) =>
            row.kind === "youth_drive" ? (
              <li key="youth-drive">
                <Link
                  className={`nivaa-row-button ${styles.row}`}
                  href="/admin/courses/ungdomsdriven"
                >
                  <strong>Ungdomsdriven</strong>
                  <span>{row.dateLabel}</span>
                  <svg aria-hidden="true" viewBox="0 0 16 16">
                    <path d="m6 3.5 4.5 4.5L6 12.5" />
                  </svg>
                </Link>
              </li>
            ) : (
              <CourseRow
                cancelled={row.cancelled}
                key={row.runId}
                label={row.locationName}
                participantCount={row.participantCount}
                run={{ id: row.runId }}
              />
            ),
          )}
        </ol>
      </section>

      {annualGroups.map(({ code, runs }) =>
        runs.length > 0 ? (
          <section
            data-testid={code === "T3" ? "t3-course-group" : "t2-course-group"}
            key={code}
          >
            <h2>Trener {code.slice(1)}</h2>
            <ol className="nivaa-row-list">
              {runs.map((run) => (
                <CourseRow
                  cancelled={run.cancelled}
                  key={run.id}
                  label={run.displayYear}
                  participantCount={participantCounts.get(run.id) ?? 0}
                  run={run}
                />
              ))}
            </ol>
          </section>
        ) : null,
      )}
    </main>
  );
}
