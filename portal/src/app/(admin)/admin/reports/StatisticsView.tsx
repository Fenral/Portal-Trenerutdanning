import Link from "next/link";
import { notFound } from "next/navigation";
import type { CSSProperties } from "react";

import { isAdministrator } from "@/features/access/require-administrator";
import { loadCoursePortfolio } from "@/features/courses/portfolio";
import {
  courseStatisticsLabel,
  levelName,
  loadTrainerOneStatistics,
  parseTrainerOneQuery,
  selectTrainerOneCourses,
  statisticsLevels,
  trainerOneQueryString,
  type StatisticsLevel,
  type TrainerOneCourseStats,
  type TrainerOneStatistics,
} from "@/features/reporting/t1-statistics";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { countLabel } from "@/lib/plural";

import styles from "./statistics.module.css";

type SearchParameters = Readonly<Record<string, string | string[] | undefined>>;

type Stats = TrainerOneStatistics["total"];

const metrics = [
  {
    key: "progresjon",
    label: "Progresjon",
    title: "Snitt progresjon",
    value: (stats: Stats) => stats.averageProgress,
  },
  {
    key: "oppmote",
    label: "Oppmøte",
    title: "Snitt oppmøte",
    value: (stats: Stats) => stats.averageAttendance,
  },
  {
    key: "oppmotekrav",
    label: "Oppmøtekrav",
    title: "Oppmøtekrav oppfylt",
    value: (stats: Stats) => percent(stats.attendanceMet, stats.enrolled),
  },
  {
    key: "praksis",
    label: "Praksis",
    title: "Praksis godkjent",
    value: (stats: Stats) => percent(stats.practiceApproved, stats.enrolled),
  },
  {
    key: "fullfort",
    label: "Fullført",
    title: "Fullført",
    value: (stats: Stats) => percent(stats.completed, stats.enrolled),
  },
] as const;

type Metric = (typeof metrics)[number];

const levelColor: Record<StatisticsLevel, string> = {
  T1: "var(--nivaa-level-1)",
  T2: "var(--nivaa-level-2)",
  T3: "var(--nivaa-level-3)",
};

function percent(part: number, whole: number): number {
  return whole ? Math.round((part / whole) * 100) : 0;
}

function share(part: number, whole: number): string {
  return whole ? `${percent(part, whole)} % av påmeldte` : "–";
}

function toSearchParams(parameters: SearchParameters): URLSearchParams {
  const result = new URLSearchParams();
  for (const [key, value] of Object.entries(parameters)) {
    for (const item of Array.isArray(value) ? value : [value]) {
      if (item !== undefined) result.append(key, item);
    }
  }
  return result;
}

export function statisticsPath(level: StatisticsLevel): string {
  return `/admin/reports/trener-${level.slice(1)}`;
}

function StatCells({ stats }: { stats: Stats }) {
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

function extreme(
  courses: readonly TrainerOneCourseStats[],
  value: (course: TrainerOneCourseStats) => number,
  direction: 1 | -1,
): TrainerOneCourseStats | null {
  if (courses.length < 2) return null;
  return courses.reduce((best, course) =>
    (value(course) - value(best)) * direction > 0 ? course : best,
  );
}

export async function StatisticsView({
  level,
  searchParams,
}: Readonly<{
  level: StatisticsLevel;
  searchParams: Promise<SearchParameters>;
}>) {
  const serverClient = await createSupabaseServerClient();
  const {
    data: { user },
  } = await serverClient.auth.getUser();
  const adminClient = createSupabaseAdminClient();
  if (!user || !(await isAdministrator(user.id, adminClient))) notFound();

  const parameters = toSearchParams(await searchParams);
  const query = parseTrainerOneQuery(parameters);
  const metric: Metric =
    metrics.find((item) => item.key === parameters.get("vis")) ?? metrics[0];
  const selection = selectTrainerOneCourses(
    await loadCoursePortfolio(adminClient),
    query,
    level,
  );
  const multipleYears =
    new Set(selection.available.map((course) => course.startYear)).size > 1;
  const statistics = await loadTrainerOneStatistics(
    adminClient,
    selection.selected,
    (course) => courseStatisticsLabel(course, multipleYears),
  );
  const { total, courses } = statistics;
  const name = levelName(level);
  const basePath = statisticsPath(level);
  const selectedIds = new Set(selection.selected.map((course) => course.id));
  const yearParameter = selection.allYears
    ? "alle"
    : String(selection.year ?? "");
  const scopeQuery = trainerOneQueryString({
    year: selection.year,
    courseIds: selection.selected.map((course) => course.id),
    isAll: selection.isAll,
    allYears: selection.allYears,
  });
  const exportQuery = trainerOneQueryString({
    year: selection.year,
    courseIds: selection.selected.map((course) => course.id),
    isAll: selection.isAll,
    allYears: selection.allYears,
    level,
  });
  const hrefWith = (changes: Record<string, string>) => {
    const next = new URLSearchParams(scopeQuery);
    if (metric !== metrics[0]) next.set("vis", metric.key);
    for (const [key, value] of Object.entries(changes)) {
      if (value) next.set(key, value);
      else next.delete(key);
    }
    const text = next.toString();
    return text ? `${basePath}?${text}` : basePath;
  };
  const yearLabel = selection.allYears
    ? "alle år"
    : String(selection.year ?? "");
  const scope = selection.isAll
    ? `Alle ${countLabel(selection.available.length, "kurs", "kurs")} · ${yearLabel}`
    : `${selection.selected.length} av ${countLabel(selection.available.length, "kurs", "kurs")} · ${yearLabel}`;
  const ranked = [...courses].sort(
    (left, right) => metric.value(right) - metric.value(left),
  );
  const average = metric.value(total);
  const sizes = courses.map((course) => course.enrolled);
  const largest =
    Math.max(...sizes) > Math.min(...sizes)
      ? extreme(courses, (course) => course.enrolled, 1)
      : null;
  const bestProgress = extreme(courses, (course) => course.averageProgress, 1);
  const lowestAttendance = extreme(
    courses,
    (course) => course.averageAttendance,
    -1,
  );
  const pageStyle = { "--level": levelColor[level] } as CSSProperties;

  return (
    <main
      className={styles.page}
      id="main-content"
      style={pageStyle}
      tabIndex={-1}
    >
      <Link className={styles.backLink} href="/admin/reports">
        ← Rapporter
      </Link>

      <header className={styles.topBar}>
        <div className={styles.titleRow}>
          <h1>Statistikk</h1>
          <nav aria-label="Nivå" className={styles.levelTabs}>
            {statisticsLevels.map((item) => (
              <Link
                aria-current={item === level ? "page" : undefined}
                className={styles.levelTab}
                href={statisticsPath(item)}
                key={item}
                style={{ "--tab": levelColor[item] } as CSSProperties}
              >
                {levelName(item)}
              </Link>
            ))}
          </nav>
        </div>

        <div className={styles.toolbar}>
          {selection.years.length > 0 ? (
            <nav aria-label="År" className={styles.segmented}>
              {[
                ...selection.years.map((year) => ({
                  key: String(year),
                  label: String(year),
                  current: !selection.allYears && selection.year === year,
                })),
                ...(selection.years.length > 1
                  ? [
                      {
                        key: "alle",
                        label: "Alle år",
                        current: selection.allYears,
                      },
                    ]
                  : []),
              ].map((item) => (
                <Link
                  aria-current={item.current ? "page" : undefined}
                  href={`${basePath}?ar=${item.key}${metric !== metrics[0] ? `&vis=${metric.key}` : ""}`}
                  key={item.key}
                >
                  {item.label}
                </Link>
              ))}
            </nav>
          ) : null}

          {selection.available.length > 1 ? (
            <details className={styles.picker}>
              <summary className={styles.toolButton}>
                <svg aria-hidden="true" viewBox="0 0 16 16">
                  <path d="M2 4h12M4.5 8h7M7 12h2" />
                </svg>
                Kurs
                <span className={styles.toolCount}>
                  {selection.isAll
                    ? "alle"
                    : `${selection.selected.length}/${selection.available.length}`}
                </span>
              </summary>
              <form
                action={basePath}
                className={styles.pickerPanel}
                method="get"
              >
                <input name="ar" type="hidden" value={yearParameter} />
                {metric !== metrics[0] ? (
                  <input name="vis" type="hidden" value={metric.key} />
                ) : null}
                <fieldset>
                  <legend>Velg kurs</legend>
                  {selection.available.map((course) => (
                    <label key={course.id}>
                      <input
                        className="nivaa-checkbox"
                        defaultChecked={
                          !selection.isAll && selectedIds.has(course.id)
                        }
                        name="kurs"
                        type="checkbox"
                        value={course.id}
                      />
                      {courseStatisticsLabel(course, multipleYears)}
                    </label>
                  ))}
                </fieldset>
                <span className={styles.pickerActions}>
                  <button
                    className="nivaa-button nivaa-button--primary"
                    type="submit"
                  >
                    Vis valgte
                  </button>
                  <Link
                    className="nivaa-button nivaa-button--secondary"
                    href={`${basePath}?ar=${yearParameter}`}
                  >
                    Alle kurs
                  </Link>
                </span>
              </form>
            </details>
          ) : null}

          <span aria-hidden="true" className={styles.divider} />
          <a
            aria-label="Last ned statistikken som Excel"
            className={styles.toolButton}
            href={`/api/reports/t1-statistikk?${exportQuery}&format=xlsx`}
          >
            <svg aria-hidden="true" viewBox="0 0 16 16">
              <path d="M8 2v8m-3-3 3 3 3-3M3 13h10" />
            </svg>
            Excel
          </a>
          <a
            aria-label="Last ned statistikken som PDF"
            className={styles.toolButton}
            href={`/api/reports/t1-statistikk?${exportQuery}&format=pdf`}
          >
            <svg aria-hidden="true" viewBox="0 0 16 16">
              <path d="M8 2v8m-3-3 3 3 3-3M3 13h10" />
            </svg>
            PDF
          </a>
        </div>
      </header>

      {selection.available.length === 0 ? (
        <p className={styles.empty}>Ingen kurs på {name} ennå.</p>
      ) : (
        <>
          <dl className={styles.kpis}>
            <div>
              <dt>Påmeldte</dt>
              <dd className={styles.kpiValue}>{total.enrolled}</dd>
              <dd className={styles.kpiNote}>
                {total.withdrawn
                  ? `${total.withdrawn} trukket`
                  : "Ingen trukket"}
              </dd>
            </div>
            <div>
              <dt>Fullført</dt>
              <dd className={styles.kpiValue}>{total.completed}</dd>
              <dd className={styles.kpiNote}>
                {share(total.completed, total.enrolled)}
              </dd>
            </div>
            <div>
              <dt>Snitt progresjon</dt>
              <dd className={styles.kpiValue}>{total.averageProgress} %</dd>
              <dd className={styles.kpiNote}>
                <Meter value={total.averageProgress} />
              </dd>
            </div>
            <div>
              <dt>Snitt oppmøte</dt>
              <dd className={styles.kpiValue}>{total.averageAttendance} %</dd>
              <dd className={styles.kpiNote}>
                <Meter value={total.averageAttendance} />
              </dd>
            </div>
            <div>
              <dt>Oppmøtekrav oppfylt</dt>
              <dd className={styles.kpiValue}>{total.attendanceMet}</dd>
              <dd className={styles.kpiNote}>
                {share(total.attendanceMet, total.enrolled)}
              </dd>
            </div>
            <div>
              <dt>Praksis godkjent</dt>
              <dd className={styles.kpiValue}>{total.practiceApproved}</dd>
              <dd className={styles.kpiNote}>
                {share(total.practiceApproved, total.enrolled)}
              </dd>
            </div>
          </dl>

          <div className={styles.split}>
            <section aria-labelledby="chart-title" className={styles.card}>
              <div className={styles.cardHeader}>
                <div>
                  <p className={styles.cardEyebrow}>{metric.title} per kurs</p>
                  <h2 id="chart-title">{scope}</h2>
                </div>
                <nav aria-label="Vis tall for" className={styles.segmented}>
                  {metrics.map((item) => (
                    <Link
                      aria-current={item === metric ? "true" : undefined}
                      href={hrefWith({
                        vis: item === metrics[0] ? "" : item.key,
                      })}
                      key={item.key}
                      scroll={false}
                    >
                      {item.label}
                    </Link>
                  ))}
                </nav>
              </div>
              <div
                className={styles.barsArea}
                style={{ "--average": `${average}%` } as CSSProperties}
              >
                <ol className={styles.bars}>
                  {ranked.map((course) => {
                    const value = metric.value(course);
                    return (
                      <li key={course.courseRunId}>
                        <Link
                          className={styles.bar}
                          href={`/admin/reports/kurs/${course.courseRunId}`}
                          style={{ "--value": `${value}%` } as CSSProperties}
                        >
                          <span className={styles.barName}>{course.place}</span>
                          <span className={styles.barValue}>
                            {value} %
                            <small>
                              {countLabel(
                                course.enrolled,
                                "deltaker",
                                "deltakere",
                              )}
                            </small>
                          </span>
                        </Link>
                      </li>
                    );
                  })}
                </ol>
                {courses.length > 1 ? (
                  <span aria-hidden="true" className={styles.averageLine} />
                ) : null}
              </div>
              {courses.length > 1 ? (
                <p className={styles.averageNote}>
                  <span aria-hidden="true" className={styles.averageSwatch} />
                  <span>
                    Snitt for utvalget: <strong>{average} %</strong>, vektet
                    etter deltakere
                  </span>
                </p>
              ) : null}
            </section>

            <aside aria-labelledby="summary-title" className={styles.card}>
              <div className={styles.cardHeader}>
                <h2 id="summary-title">Sammendrag</h2>
              </div>
              <dl className={styles.summary}>
                <div>
                  <dt>Kurs i utvalget</dt>
                  <dd>{courses.length}</dd>
                </div>
                <div>
                  <dt>Påmeldte</dt>
                  <dd>{total.enrolled}</dd>
                </div>
                <div>
                  <dt>Trukket</dt>
                  <dd>{total.withdrawn}</dd>
                </div>
                <div>
                  <dt>Igjen å fullføre</dt>
                  <dd>{total.enrolled - total.completed}</dd>
                </div>
                <div>
                  <dt>Mangler godkjent praksis</dt>
                  <dd>{total.enrolled - total.practiceApproved}</dd>
                </div>
                <div>
                  <dt>Under oppmøtekravet</dt>
                  <dd className={styles.attention}>
                    {total.enrolled - total.attendanceMet}
                  </dd>
                </div>
                {largest ? (
                  <div>
                    <dt>Største kurs</dt>
                    <dd>
                      {largest.place} <small>{largest.enrolled}</small>
                    </dd>
                  </div>
                ) : null}
                {bestProgress ? (
                  <div>
                    <dt>Høyest progresjon</dt>
                    <dd className={styles.positive}>
                      {bestProgress.place}{" "}
                      <small>{bestProgress.averageProgress} %</small>
                    </dd>
                  </div>
                ) : null}
                {lowestAttendance ? (
                  <div>
                    <dt>Lavest oppmøte</dt>
                    <dd className={styles.attention}>
                      {lowestAttendance.place}{" "}
                      <small>{lowestAttendance.averageAttendance} %</small>
                    </dd>
                  </div>
                ) : null}
              </dl>
            </aside>
          </div>

          <section aria-labelledby="per-course" className={styles.card}>
            <div className={styles.cardHeader}>
              <div>
                <h2 id="per-course">Per kurs</h2>
                <p>Trukne deltakere telles bare i siste kolonne.</p>
              </div>
            </div>
            <div className={styles.tableScroll}>
              <table className={styles.table}>
                <thead>
                  <tr>
                    <th scope="col">{level === "T1" ? "Kurssted" : "Kurs"}</th>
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
                  {courses.map((course) => (
                    <tr key={course.courseRunId}>
                      <th scope="row">
                        <Link
                          href={`/admin/reports/kurs/${course.courseRunId}`}
                        >
                          {course.place}
                        </Link>
                      </th>
                      <StatCells stats={course} />
                    </tr>
                  ))}
                </tbody>
                {courses.length > 1 ? (
                  <tfoot>
                    <tr>
                      <th scope="row">Totalt</th>
                      <StatCells stats={total} />
                    </tr>
                  </tfoot>
                ) : null}
              </table>
            </div>
          </section>
        </>
      )}
    </main>
  );
}

function Meter({ value }: { value: number }) {
  return (
    <span aria-hidden="true" className={styles.meter}>
      <span style={{ width: `${Math.min(100, Math.max(0, value))}%` }} />
    </span>
  );
}
