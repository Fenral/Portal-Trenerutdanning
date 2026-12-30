import Link from "next/link";
import { notFound } from "next/navigation";

import { isAdministrator } from "@/features/access/require-administrator";
import {
  loadCoursePortfolio,
  loadParticipantCounts,
  type CourseRunView,
} from "@/features/courses/portfolio";
import {
  ANNUAL_PART_LABEL,
  ANNUAL_PARTS,
  annualYears,
} from "@/features/reporting/annual-report";
import {
  levelName,
  selectTrainerOneCourses,
  statisticsLevels,
} from "@/features/reporting/t1-statistics";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { pageTitle } from "@/lib/brand";
import { countLabel } from "@/lib/plural";

import styles from "./page.module.css";

export const metadata = {
  title: pageTitle("Rapporter"),
};

export const dynamic = "force-dynamic";

type ReportsPageProps = Readonly<{
  searchParams: Promise<
    Readonly<Record<string, string | string[] | undefined>>
  >;
}>;

function Chevron() {
  return (
    <svg aria-hidden="true" className={styles.chevron} viewBox="0 0 16 16">
      <path d="m6 3.5 4.5 4.5L6 12.5" />
    </svg>
  );
}

function LevelSection({
  code,
  name,
  courses,
  counts,
}: {
  code: "T2" | "T3";
  name: string;
  courses: readonly CourseRunView[];
  counts: ReadonlyMap<string, number>;
}) {
  const headingId = `reports-${code.toLowerCase()}`;
  return (
    <section aria-labelledby={headingId} className={styles.reports}>
      <div className={styles.sectionHeading}>
        <h2 id={headingId}>{name}</h2>
        <span className={styles.statsActions}>
          {courses.length > 0 ? (
            <Link
              className="nivaa-button nivaa-button--secondary"
              href={`/admin/reports/trener-${code.slice(1)}`}
            >
              Statistikk
            </Link>
          ) : null}
        </span>
      </div>
      {courses.length === 0 ? (
        <p className={styles.empty}>Ingen kurs på {name} ennå.</p>
      ) : (
        <ul className={styles.courseList}>
          {courses.map((course) => (
            <li className={styles.plainRow} key={course.id}>
              <Link
                className={styles.courseLink}
                href={`/admin/reports/kurs/${course.id}`}
              >
                <span className={styles.courseName}>{course.displayYear}</span>
                <span className={styles.courseMeta}>
                  {countLabel(
                    counts.get(course.id) ?? 0,
                    "deltaker",
                    "deltakere",
                  )}
                </span>
                <Chevron />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export default async function AdminReportsPage({
  searchParams,
}: ReportsPageProps) {
  const serverClient = await createSupabaseServerClient();
  const {
    data: { user },
  } = await serverClient.auth.getUser();
  const adminClient = createSupabaseAdminClient();
  if (!user || !(await isAdministrator(user.id, adminClient))) notFound();

  const parameters = await searchParams;
  const rawYear = Number(
    Array.isArray(parameters.ar) ? parameters.ar[0] : parameters.ar,
  );
  const [courses, counts] = await Promise.all([
    loadCoursePortfolio(adminClient),
    loadParticipantCounts(adminClient),
  ]);
  const trainerOne = selectTrainerOneCourses(courses, {
    year: Number.isInteger(rawYear) ? rawYear : null,
    courseIds: [],
  });
  const annual = annualYears(courses, null, new Date());
  const nothingFound = parameters.ingen !== undefined;
  const byYearDescending = (left: CourseRunView, right: CourseRunView) =>
    right.startYear - left.startYear;
  const trainerTwo = courses
    .filter((course) => course.templateCode === "T2")
    .sort(byYearDescending);
  const trainerThree = courses
    .filter((course) => course.templateCode === "T3")
    .sort(byYearDescending);

  return (
    <main className={styles.page} id="main-content" tabIndex={-1}>
      <header className={styles.hero}>
        <div>
          <h1>Rapporter</h1>
        </div>
        <Link
          className="nivaa-button nivaa-button--secondary"
          href="/admin/reports/fullforing"
        >
          Fullført og mangler
        </Link>
      </header>

      {annual.year === null ? null : (
        <section aria-labelledby="reports-annual" className={styles.reports}>
          <div className={styles.sectionHeading}>
            <h2 id="reports-annual">Årsrapport</h2>
          </div>
          {nothingFound ? (
            <p className={styles.annualNotice} role="alert">
              Ingen kurs for det valget.
            </p>
          ) : null}
          <form
            action="/api/reports/arsrapport"
            className={styles.annual}
            method="get"
          >
            <label className={styles.annualYear}>
              År
              <select defaultValue={annual.year} name="ar">
                {annual.years.map((year) => (
                  <option key={year} value={year}>
                    {year}
                  </option>
                ))}
              </select>
            </label>
            <button
              className="nivaa-button nivaa-button--primary"
              type="submit"
            >
              Last ned
              <span className="nivaa-sr-only"> årsrapporten som Excel</span>
            </button>
            <details className={`nivaa-fold ${styles.annualFold}`}>
              <summary>Innhold</summary>
              <div className={styles.annualChoices}>
                <fieldset>
                  <legend>Nivå</legend>
                  {statisticsLevels.map((level) => (
                    <label className="nivaa-check" key={level}>
                      <input
                        className="nivaa-checkbox"
                        defaultChecked
                        name="niva"
                        type="checkbox"
                        value={level}
                      />
                      <span>{levelName(level)}</span>
                    </label>
                  ))}
                </fieldset>
                <fieldset>
                  <legend>Ark</legend>
                  {ANNUAL_PARTS.map((part) => (
                    <label className="nivaa-check" key={part}>
                      <input
                        className="nivaa-checkbox"
                        defaultChecked
                        name="innhold"
                        type="checkbox"
                        value={part}
                      />
                      <span>{ANNUAL_PART_LABEL[part]}</span>
                    </label>
                  ))}
                </fieldset>
                <fieldset>
                  <legend>Pensum</legend>
                  <label className="nivaa-check">
                    <input
                      className="nivaa-checkbox"
                      name="detalj"
                      type="checkbox"
                      value="del"
                    />
                    <span>Hver pensumdel</span>
                  </label>
                </fieldset>
              </div>
            </details>
          </form>
        </section>
      )}

      <section aria-labelledby="reports-t1" className={styles.reports}>
        <div className={styles.sectionHeading}>
          <h2 id="reports-t1">Trener 1</h2>
          {trainerOne.available.length > 0 ? (
            <span className={styles.statsActions}>
              <a
                className="nivaa-button nivaa-button--secondary"
                href={`/api/reports/arsrapport?ar=${trainerOne.year}&niva=T1&innhold=nif`}
              >
                NIF
                <span className="nivaa-sr-only">
                  {" "}
                  oppmøtelister for alle Trener 1-kurs {trainerOne.year} i én
                  Excel-fil
                </span>
              </a>
              <button
                className="nivaa-button nivaa-button--secondary"
                form="t1-statistikk"
                type="submit"
              >
                Statistikk
                <span className="nivaa-sr-only">
                  {" "}
                  for valgte kurs, eller alle når ingen er valgt
                </span>
              </button>
            </span>
          ) : null}
        </div>

        {trainerOne.years.length > 1 ? (
          <nav aria-label="År for Trener 1" className={styles.yearTabs}>
            {trainerOne.years.map((year) => (
              <Link
                aria-current={year === trainerOne.year ? "page" : undefined}
                className={styles.yearTab}
                href={`/admin/reports?ar=${year}`}
                key={year}
              >
                {year}
              </Link>
            ))}
          </nav>
        ) : null}

        {trainerOne.available.length === 0 ? (
          <p className={styles.empty}>Ingen Trener 1-kurs ennå.</p>
        ) : (
          <form
            action="/admin/reports/trener-1"
            id="t1-statistikk"
            method="get"
          >
            <input name="ar" type="hidden" value={trainerOne.year ?? ""} />
            <ul className={styles.courseList}>
              {trainerOne.available.map((course) => {
                const place = course.locationName ?? course.title;
                return (
                  <li className={styles.courseRow} key={course.id}>
                    <label className={styles.courseCheck}>
                      <input
                        className="nivaa-checkbox"
                        name="kurs"
                        type="checkbox"
                        value={course.id}
                      />
                      <span className="nivaa-sr-only">
                        Velg {place} til statistikk
                      </span>
                    </label>
                    <Link
                      className={styles.courseLink}
                      href={`/admin/reports/kurs/${course.id}`}
                    >
                      <span className={styles.courseName}>{place}</span>
                      <span className={styles.courseMeta}>
                        {countLabel(
                          counts.get(course.id) ?? 0,
                          "deltaker",
                          "deltakere",
                        )}
                      </span>
                      <Chevron />
                    </Link>
                  </li>
                );
              })}
            </ul>
          </form>
        )}
      </section>

      <LevelSection
        code="T2"
        counts={counts}
        courses={trainerTwo}
        name="Trener 2"
      />
      <LevelSection
        code="T3"
        counts={counts}
        courses={trainerThree}
        name="Trener 3"
      />

      <details className="nivaa-fold">
        <summary>Om tallene</summary>
        <p>
          Deltakere som har trukket seg, er ikke med i snittene. Fullt oppmøte
          vises som «x», fullt fravær som «o» og delvis oppmøte som prosent.
        </p>
      </details>
    </main>
  );
}
