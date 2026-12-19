import Link from "next/link";
import { notFound } from "next/navigation";

import { isAdministrator } from "@/features/access/require-administrator";
import { loadCoursePortfolio } from "@/features/courses/portfolio";
import {
  loadTrainerOneStatistics,
  parseTrainerOneQuery,
  selectTrainerOneCourses,
  trainerOneQueryString,
  type TrainerOneStatistics,
} from "@/features/reporting/t1-statistics";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { pageTitle } from "@/lib/brand";

import styles from "../page.module.css";

export const metadata = {
  title: pageTitle("Statistikk Trener 1"),
};

export const dynamic = "force-dynamic";

type StatisticsPageProps = Readonly<{
  searchParams: Promise<
    Readonly<Record<string, string | string[] | undefined>>
  >;
}>;

function toSearchParams(
  parameters: Readonly<Record<string, string | string[] | undefined>>,
): URLSearchParams {
  const result = new URLSearchParams();
  for (const [key, value] of Object.entries(parameters)) {
    for (const item of Array.isArray(value) ? value : [value]) {
      if (item !== undefined) result.append(key, item);
    }
  }
  return result;
}

function share(part: number, whole: number): string {
  return whole ? `${Math.round((part / whole) * 100)} %` : "–";
}

function StatCells({ stats }: { stats: TrainerOneStatistics["total"] }) {
  return (
    <>
      <td>{stats.enrolled}</td>
      <td>{stats.completed}</td>
      <td>{stats.averageProgress} %</td>
      <td>{stats.averageAttendance} %</td>
      <td>{stats.attendanceMet}</td>
      <td>{stats.practiceApproved}</td>
      <td>{stats.withdrawn}</td>
    </>
  );
}

export default async function TrainerOneStatisticsPage({
  searchParams,
}: StatisticsPageProps) {
  const serverClient = await createSupabaseServerClient();
  const {
    data: { user },
  } = await serverClient.auth.getUser();
  const adminClient = createSupabaseAdminClient();
  if (!user || !(await isAdministrator(user.id, adminClient))) notFound();

  const query = parseTrainerOneQuery(toSearchParams(await searchParams));
  const selection = selectTrainerOneCourses(
    await loadCoursePortfolio(adminClient),
    query,
  );
  const statistics = await loadTrainerOneStatistics(
    adminClient,
    selection.selected,
  );
  const { total } = statistics;
  const selectedIds = new Set(selection.selected.map((course) => course.id));
  const queryString = trainerOneQueryString({
    year: selection.year,
    courseIds: selection.selected.map((course) => course.id),
    isAll: selection.isAll,
  });
  const yearLabel = selection.year ?? "";
  const scope = selection.isAll
    ? `Alle ${selection.available.length} kurs i ${yearLabel}`
    : `${selection.selected.length} av ${selection.available.length} kurs i ${yearLabel}: ${statistics.courses.map((course) => course.place).join(", ")}`;

  return (
    <main className={styles.page} id="main-content" tabIndex={-1}>
      <Link className={styles.backLink} href="/admin/reports">
        ← Rapporter
      </Link>
      <header className={styles.hero}>
        <div>
          <p className={styles.eyebrow}>Rapporter · Trener 1</p>
          <h1>
            {selection.isAll
              ? `Trener 1 totalt ${yearLabel}`
              : "Statistikk for valgte kurs"}
          </h1>
          <p>{scope}</p>
        </div>
        <span className={styles.formatLinks}>
          <a
            aria-label="Last ned statistikken som Excel"
            className={styles.formatLink}
            href={`/api/reports/t1-statistikk?${queryString}&format=xlsx`}
          >
            Excel
          </a>
          <a
            aria-label="Last ned statistikken som PDF"
            className={styles.formatLink}
            href={`/api/reports/t1-statistikk?${queryString}&format=pdf`}
          >
            PDF
          </a>
        </span>
      </header>

      <dl className={styles.kpis}>
        <div>
          <dt>Påmeldte</dt>
          <dd>{total.enrolled}</dd>
        </div>
        <div>
          <dt>Fullført</dt>
          <dd>
            {total.completed}
            <small>{share(total.completed, total.enrolled)}</small>
          </dd>
        </div>
        <div>
          <dt>Snitt progresjon</dt>
          <dd>{total.averageProgress} %</dd>
        </div>
        <div>
          <dt>Snitt oppmøte</dt>
          <dd>{total.averageAttendance} %</dd>
        </div>
        <div>
          <dt>Oppmøtekrav oppfylt</dt>
          <dd>
            {total.attendanceMet}
            <small>{share(total.attendanceMet, total.enrolled)}</small>
          </dd>
        </div>
        <div>
          <dt>Praksis godkjent</dt>
          <dd>
            {total.practiceApproved}
            <small>{share(total.practiceApproved, total.enrolled)}</small>
          </dd>
        </div>
      </dl>

      <section aria-labelledby="per-course" className={styles.reports}>
        <div className={styles.sectionHeading}>
          <div>
            <h2 id="per-course">Per kurs</h2>
            <p>Trukne deltakere telles bare i siste kolonne.</p>
          </div>
        </div>
        <div className={styles.tableScroll}>
          <table className={styles.statsTable}>
            <thead>
              <tr>
                <th scope="col">Kurssted</th>
                <th scope="col">Påmeldte</th>
                <th scope="col">Fullført</th>
                <th scope="col">Snitt progresjon</th>
                <th scope="col">Snitt oppmøte</th>
                <th scope="col">Oppmøtekrav oppfylt</th>
                <th scope="col">Praksis godkjent</th>
                <th scope="col">Trukket</th>
              </tr>
            </thead>
            <tbody>
              {statistics.courses.map((course) => (
                <tr key={course.courseRunId}>
                  <th scope="row">
                    <Link href={`/admin/reports/kurs/${course.courseRunId}`}>
                      {course.place}
                    </Link>
                  </th>
                  <StatCells stats={course} />
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr>
                <th scope="row">Totalt</th>
                <StatCells stats={total} />
              </tr>
            </tfoot>
          </table>
        </div>
      </section>

      <section aria-labelledby="choose-courses" className={styles.reports}>
        <div className={styles.sectionHeading}>
          <div>
            <h2 id="choose-courses">Velg kurs</h2>
            <p>Hak av ett eller flere kurs og oppdater.</p>
          </div>
        </div>
        <form
          action="/admin/reports/trener-1"
          className={styles.chooser}
          method="get"
        >
          <input name="ar" type="hidden" value={selection.year ?? ""} />
          <fieldset>
            <legend className="nivaa-sr-only">Trener 1-kurs</legend>
            {selection.available.map((course) => (
              <label className={styles.chip} key={course.id}>
                <input
                  className="nivaa-checkbox"
                  defaultChecked={
                    !selection.isAll && selectedIds.has(course.id)
                  }
                  name="kurs"
                  type="checkbox"
                  value={course.id}
                />
                {course.locationName ?? course.title}
              </label>
            ))}
          </fieldset>
          <span className={styles.statsActions}>
            <button
              className="nivaa-button nivaa-button--primary"
              type="submit"
            >
              Vis statistikk
            </button>
            <Link
              className="nivaa-button nivaa-button--secondary"
              href={`/admin/reports/trener-1?ar=${yearLabel}`}
            >
              Alle kurs
            </Link>
          </span>
        </form>
        {selection.years.length > 1 ? (
          <nav aria-label="År" className={styles.yearTabs}>
            {selection.years.map((year) => (
              <Link
                aria-current={year === selection.year ? "page" : undefined}
                className={styles.yearTab}
                href={`/admin/reports/trener-1?ar=${year}`}
                key={year}
              >
                {year}
              </Link>
            ))}
          </nav>
        ) : null}
      </section>
    </main>
  );
}
