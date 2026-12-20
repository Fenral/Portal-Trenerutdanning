import Link from "next/link";
import { notFound } from "next/navigation";

import { isAdministrator } from "@/features/access/require-administrator";
import {
  loadCoursePortfolio,
  loadParticipantCounts,
  type CourseRunView,
} from "@/features/courses/portfolio";
import { selectTrainerOneCourses } from "@/features/reporting/t1-statistics";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { pageTitle } from "@/lib/brand";
import { countLabel } from "@/lib/plural";

import { CourseReportPanel } from "./CourseReportPanel";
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
        <div className={styles.levelHeading}>
          <span className={styles.level}>{code}</span>
          <div>
            <h2 id={headingId}>{name}</h2>
            <p>Ett kurs per år. Rapportene lastes ned rett herfra.</p>
          </div>
        </div>
        <span className={styles.statsActions}>
          <strong>{countLabel(courses.length, "kurs", "kurs")}</strong>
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
        <div className={styles.reportList}>
          {courses.map((course) => (
            <article className={styles.courseReportCard} key={course.id}>
              <div className={styles.courseReportHeader}>
                <div className={styles.reportIdentity}>
                  <h3>
                    <Link href={`/admin/reports/kurs/${course.id}`}>
                      {course.title}
                    </Link>
                  </h3>
                  <p>
                    {course.displayYear}
                    {course.locationName ? ` · ${course.locationName}` : ""}
                    {` · ${countLabel(counts.get(course.id) ?? 0, "deltaker", "deltakere")}`}
                  </p>
                </div>
              </div>
              <CourseReportPanel course={course} />
            </article>
          ))}
        </div>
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
  const trainerOneParticipants = trainerOne.available.reduce(
    (sum, course) => sum + (counts.get(course.id) ?? 0),
    0,
  );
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
          <p className={styles.eyebrow}>Administrator · rapportering</p>
          <h1>Rapporter</h1>
          <p>
            Rapporter per kurs på Trener 1, 2 og 3, og statistikk for Trener 1
            totalt eller for kursene du velger. Deltakere som har trukket seg
            holdes utenfor snittene.
          </p>
        </div>
        <span className={styles.formatBadge}>Excel · PDF</span>
      </header>

      <section aria-labelledby="reports-t1" className={styles.reports}>
        <div className={styles.sectionHeading}>
          <div className={styles.levelHeading}>
            <span className={styles.level}>T1</span>
            <div>
              <h2 id="reports-t1">Trener 1</h2>
              <p>
                Klikk på et kurs for rapportene. Hak av kurs for å ta ut
                statistikk for dem.
              </p>
            </div>
          </div>
          <strong>
            {countLabel(trainerOne.available.length, "kurs", "kurs")}
            {" · "}
            {countLabel(trainerOneParticipants, "deltaker", "deltakere")}
          </strong>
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
          <form action="/admin/reports/trener-1" method="get">
            <input name="ar" type="hidden" value={trainerOne.year ?? ""} />
            <div className={styles.statsBar}>
              <span>
                <strong>Statistikk</strong> for Trener 1 {trainerOne.year ?? ""}
              </span>
              <span className={styles.statsActions}>
                <button
                  className="nivaa-button nivaa-button--secondary"
                  type="submit"
                >
                  Statistikk for valgte
                </button>
                <Link
                  className="nivaa-button nivaa-button--primary"
                  href={`/admin/reports/trener-1?ar=${trainerOne.year ?? ""}`}
                >
                  Trener 1 totalt
                </Link>
              </span>
            </div>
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
                        {course.displayYear}
                        {" · "}
                        {countLabel(
                          counts.get(course.id) ?? 0,
                          "deltaker",
                          "deltakere",
                        )}
                        {" · "}
                        {countLabel(
                          course.sessions.length,
                          "samling",
                          "samlinger",
                        )}
                      </span>
                      <span aria-hidden="true" className={styles.chevron}>
                        Rapporter ›
                      </span>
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

      <aside aria-label="Om delvis fravær" className={styles.note}>
        <strong>Om delvis fravær</strong>
        <p>
          Fullt oppmøte vises som «x», fullt fravær som «o» og delvis oppmøte
          som en objektiv prosent. Det gjør enkelttimer med fravær synlige i
          rapporten.
        </p>
      </aside>
    </main>
  );
}
