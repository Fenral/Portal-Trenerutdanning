import Link from "next/link";
import { notFound } from "next/navigation";

import { isAdministrator } from "@/features/access/require-administrator";
import { loadCoursePortfolio } from "@/features/courses/portfolio";
import { BackIcon } from "@/features/learning/icons";
import {
  buildCompletionMatrix,
  completionQueryString,
  loadMatrixCourses,
  parseCompletionQuery,
  selectCompletionCourses,
} from "@/features/reporting/completion-matrix";
import {
  levelName,
  statisticsLevels,
} from "@/features/reporting/t1-statistics";
import { pageTitle } from "@/lib/brand";
import { countLabel } from "@/lib/plural";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";

import { FilterForm } from "./FilterForm";
import styles from "./page.module.css";

export const metadata = {
  title: pageTitle("Fullført og mangler"),
};

export const dynamic = "force-dynamic";

type PageProps = Readonly<{
  searchParams: Promise<
    Readonly<Record<string, string | string[] | undefined>>
  >;
}>;

function toSearchParams(
  query: Readonly<Record<string, string | string[] | undefined>>,
): URLSearchParams {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    for (const item of Array.isArray(value) ? value : [value]) {
      if (item) params.append(key, item);
    }
  }
  return params;
}

/** Hva hver deltaker har fullført og mangler, på ett eller flere kurs. */
export default async function CompletionReportPage({
  searchParams,
}: PageProps) {
  const client = await createSupabaseServerClient();
  const {
    data: { user },
  } = await client.auth.getUser();
  const admin = createSupabaseAdminClient();
  if (!user || !(await isAdministrator(user.id, admin))) notFound();

  const selection = selectCompletionCourses(
    await loadCoursePortfolio(admin),
    parseCompletionQuery(toSearchParams(await searchParams)),
  );
  const matrix = buildCompletionMatrix(
    await loadMatrixCourses(
      client,
      selection.selected.map((course) => course.id),
    ),
    selection.labels,
    { onlyMissing: selection.onlyMissing },
  );
  const query = completionQueryString(selection);

  return (
    <main className={styles.page} id="main-content" tabIndex={-1}>
      <Link className={styles.backLink} href="/admin/reports">
        <BackIcon />
        Rapporter
      </Link>
      <header className={styles.hero}>
        <h1>Fullført og mangler</h1>
        {matrix.rows.length > 0 ? (
          <a
            className="nivaa-button nivaa-button--primary"
            href={`/api/reports/fullforing?${query}`}
          >
            Last ned Excel
          </a>
        ) : null}
      </header>

      {/* Nøkkelen gjør at feltene følger adressen etter hvert valg. */}
      <FilterForm className={styles.filters} key={query}>
        <label>
          Nivå
          <select defaultValue={selection.level} name="niva">
            {statisticsLevels.map((level) => (
              <option key={level} value={level}>
                {levelName(level)}
              </option>
            ))}
          </select>
        </label>
        <label>
          År
          <select defaultValue={selection.year ?? "alle"} name="ar">
            {/* Tom verdi gir standardåret når nivået byttes. */}
            <option hidden value="">
              Siste
            </option>
            <option value="alle">Alle år</option>
            {selection.years.map((year) => (
              <option key={year} value={year}>
                {year}
              </option>
            ))}
          </select>
        </label>
        {selection.places.length > 0 ? (
          <label>
            Sted
            <select defaultValue={selection.place} name="sted">
              <option value="">Alle steder</option>
              {selection.places.map((place) => (
                <option key={place} value={place}>
                  {place}
                </option>
              ))}
            </select>
          </label>
        ) : null}
        <label>
          Kurs
          <select defaultValue={selection.picked[0]?.id ?? ""} name="kurs">
            <option value="">Alle kurs</option>
            {selection.courses.map((course) => (
              <option key={course.id} value={course.id}>
                {selection.labels.get(course.id)}
              </option>
            ))}
          </select>
        </label>
        <label className={`nivaa-check ${styles.check}`}>
          <input
            className="nivaa-checkbox"
            defaultChecked={selection.onlyMissing}
            name="mangler"
            type="checkbox"
            value="1"
          />
          <span>Bare dem som mangler noe</span>
        </label>
        <noscript>
          <button
            className="nivaa-button nivaa-button--secondary"
            type="submit"
          >
            Vis
          </button>
        </noscript>
      </FilterForm>

      <p className={styles.count} role="status">
        {countLabel(matrix.rows.length, "deltaker", "deltakere")}
        {selection.onlyMissing
          ? " mangler noe"
          : `, ${matrix.rows.filter((row) => row.complete).length} har fullført alt`}
      </p>

      {matrix.rows.length === 0 ? null : (
        <div
          aria-label="Fullført og mangler per deltaker"
          className={styles.scroll}
          role="region"
          tabIndex={0}
        >
          <table className={styles.table}>
            <thead>
              <tr>
                <th scope="col">Deltaker</th>
                {matrix.columns.map((column) => (
                  <th key={column.key} scope="col">
                    {column.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {matrix.rows.map((row) => (
                <tr key={row.enrollmentId}>
                  <th scope="row">
                    <Link
                      href={`/admin/courses/${row.courseRunId}/deltaker/${row.enrollmentId}`}
                    >
                      {row.name}
                    </Link>
                    <small>{row.courseLabel}</small>
                  </th>
                  {matrix.columns.map((column) => {
                    const cell = row.cells.get(column.key);
                    return (
                      <td
                        data-state={
                          cell ? (cell.done ? "done" : "missing") : undefined
                        }
                        key={column.key}
                      >
                        {!cell ? (
                          "–"
                        ) : cell.done ? (
                          <>
                            <span aria-hidden="true">✓</span>
                            <span className="nivaa-sr-only">Fullført</span>
                          </>
                        ) : (
                          <>
                            Mangler
                            {cell.progress ? (
                              <small>{cell.progress}</small>
                            ) : null}
                          </>
                        )}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </main>
  );
}
