import { SelectField, TextField } from "@/components/ui/Field";
import Link from "next/link";

import { requireAdministratorActor } from "@/features/access/accounts/actor";
import { UNKNOWN_AREA } from "@/features/locations/club-regions";
import {
  filterParticipants,
  GROUP_LABEL,
  groupParticipants,
  LEVEL_LABEL,
  loadParticipantEntries,
  parseParticipantFilters,
  participantFilterOptions,
  participantFilterQuery,
  STATE_LABEL,
  STATUS_LABEL,
  summarizeParticipants,
  type GroupBy,
  type ParticipantFilters,
  type ParticipantGroup,
} from "@/features/people/participant-overview";
import { pageTitle } from "@/lib/brand";

import reportStyles from "../reports/page.module.css";
import styles from "./page.module.css";

export const metadata = {
  title: pageTitle("Deltakere"),
};

export const dynamic = "force-dynamic";

const LIST_LIMIT = 300;

type PageProps = Readonly<{
  searchParams: Promise<
    Readonly<Record<string, string | string[] | undefined>>
  >;
}>;

function toSearchParams(
  parameters: Readonly<Record<string, string | string[] | undefined>>,
): URLSearchParams {
  const result = new URLSearchParams();
  for (const [key, value] of Object.entries(parameters)) {
    const first = Array.isArray(value) ? value[0] : value;
    if (first !== undefined) result.set(key, first);
  }
  return result;
}

function href(
  filters: ParticipantFilters,
  override: Partial<ParticipantFilters> = {},
): string {
  const query = participantFilterQuery(filters, override);
  return query ? `/admin/deltakere?${query}` : "/admin/deltakere";
}

const dateFormat = new Intl.DateTimeFormat("nb-NO", {
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  timeZone: "UTC",
});

function formatDate(day: string): string {
  return dateFormat.format(new Date(`${day}T00:00:00Z`));
}

/** Klikk på en gruppe filtrerer på den og viser neste nivå under. */
function drillDown(
  filters: ParticipantFilters,
  group: ParticipantGroup,
): Partial<ParticipantFilters> | null {
  switch (filters.groupBy) {
    case "omrade":
      return { area: group.key, groupBy: "fylke" };
    case "fylke":
      return { area: group.key, groupBy: "klubb" };
    case "klubb":
      return { club: group.key, groupBy: "niva" };
    case "niva": {
      const level = (["T1", "T2", "T3"] as const).find(
        (code) => LEVEL_LABEL[code] === group.key,
      );
      return level ? { level, groupBy: "ar" } : null;
    }
    case "ar":
      return { year: Number(group.key), groupBy: "omrade" };
  }
}

function Rate({ value }: Readonly<{ value: number | null }>) {
  if (value === null) return <>–</>;
  return (
    <>
      {value} %
      <span aria-hidden="true" className={styles.bar}>
        <span style={{ width: `${value}%` }} />
      </span>
    </>
  );
}

export default async function ParticipantsPage({ searchParams }: PageProps) {
  // Layouten er ikke en tilgangssperre; siden sjekker selv at brukeren er admin.
  const { adminClient } = await requireAdministratorActor();
  const filters = parseParticipantFilters(toSearchParams(await searchParams));
  const entries = await loadParticipantEntries(adminClient);
  const options = participantFilterOptions(entries);
  const selected = filterParticipants(entries, filters);
  const summary = summarizeParticipants(selected);
  const groups = groupParticipants(selected, filters.groupBy);
  const listed = selected.slice(0, LIST_LIMIT);

  const active: { label: string; clear: Partial<ParticipantFilters> }[] = [];
  if (filters.search)
    active.push({ label: `«${filters.search}»`, clear: { search: "" } });
  if (filters.level)
    active.push({ label: LEVEL_LABEL[filters.level], clear: { level: "" } });
  if (filters.area) active.push({ label: filters.area, clear: { area: "" } });
  if (filters.club) active.push({ label: filters.club, clear: { club: "" } });
  if (filters.year)
    active.push({ label: String(filters.year), clear: { year: null } });
  if (filters.status)
    active.push({
      label: STATUS_LABEL[filters.status],
      clear: { status: "" },
    });

  return (
    <main className={reportStyles.page} id="main-content" tabIndex={-1}>
      <header className={reportStyles.hero}>
        <div>
          <h1>Deltakere</h1>
        </div>
        <div className={styles.actions}>
          <Link
            className="ds-button"
            data-variant="secondary"
            href="/admin/people/duplicates"
          >
            Duplikater
          </Link>
          <a
            className="ds-button"
            data-variant="secondary"
            download
            href={`/api/reports/arkiv?${participantFilterQuery(filters)}`}
          >
            Excel
          </a>
        </div>
      </header>

      <section
        aria-labelledby="filter-heading"
        className={reportStyles.reports}
      >
        <h2 className="nivaa-sr-only" id="filter-heading">
          Filter
        </h2>
        <form action="/admin/deltakere" className={styles.filters} method="get">
          <TextField
            fieldClassName={styles.field}
            label="Søk"
            defaultValue={filters.search}
            maxLength={80}
            name="sok"
            placeholder="Navn, e-post, tlf."
            type="search"
          />
          <SelectField
            fieldClassName={styles.field}
            label="Nivå"
            defaultValue={filters.level}
            name="niva"
          >
            <option value="">Alle nivåer</option>
            <option value="T1">Trener 1</option>
            <option value="T2">Trener 2</option>
            <option value="T3">Trener 3</option>
          </SelectField>
          <SelectField
            fieldClassName={styles.field}
            label="Område"
            defaultValue={filters.area}
            name="omrade"
          >
            <option value="">Hele landet</option>
            {options.regions.map((group) => (
              <optgroup key={group.region} label={group.region}>
                <option value={group.region}>Hele {group.region}</option>
                {group.counties.map((county) => (
                  <option key={county} value={county}>
                    {county}
                  </option>
                ))}
              </optgroup>
            ))}
            {options.hasUnknownArea ? (
              <option value={UNKNOWN_AREA}>{UNKNOWN_AREA}</option>
            ) : null}
          </SelectField>
          <SelectField
            fieldClassName={styles.field}
            label="Klubb"
            defaultValue={filters.club}
            name="klubb"
          >
            <option value="">Alle klubber</option>
            {options.clubs.map((club) => (
              <option key={club} value={club}>
                {club}
              </option>
            ))}
          </SelectField>
          <SelectField
            fieldClassName={styles.field}
            label="Fullført"
            defaultValue={filters.status}
            name="status"
          >
            <option value="">Alle unntatt sluttet</option>
            <option value="fullfort">Fullført</option>
            <option value="ikke-fullfort">Ikke fullført</option>
            <option value="trukket">Sluttet</option>
          </SelectField>
          <SelectField
            fieldClassName={styles.field}
            label="År"
            defaultValue={filters.year ?? ""}
            name="ar"
          >
            <option value="">Alle år</option>
            {options.years.map((year) => (
              <option key={year} value={year}>
                {year}
              </option>
            ))}
          </SelectField>
          {filters.groupBy !== "omrade" ? (
            <input name="fordel" type="hidden" value={filters.groupBy} />
          ) : null}
          <span className={styles.actions}>
            <button className="ds-button" data-variant="primary" type="submit">
              Vis
            </button>
            {active.length ? (
              <Link
                className="ds-button"
                data-variant="secondary"
                href={href(filters, {
                  level: "",
                  area: "",
                  club: "",
                  status: "",
                  search: "",
                  year: null,
                })}
              >
                Nullstill
              </Link>
            ) : null}
          </span>
        </form>
        {active.length ? (
          <p className={styles.activeFilters}>
            {active.map((item) => (
              <Link
                aria-label={`Fjern filteret ${item.label}`}
                href={href(filters, item.clear)}
                key={item.label}
              >
                {item.label} <span aria-hidden="true">×</span>
              </Link>
            ))}
          </p>
        ) : null}
      </section>

      <dl className={reportStyles.kpis}>
        <div>
          <dt>Påmeldinger</dt>
          <dd>
            {summary.total}
            <small>{summary.people} personer</small>
          </dd>
        </div>
        <div>
          <dt>Fullført</dt>
          <dd>{summary.completed}</dd>
        </div>
        <div>
          <dt>Ikke fullført</dt>
          <dd>{summary.notCompleted}</dd>
        </div>
        <div>
          <dt>Andel fullført</dt>
          <dd>
            {summary.completionRate === null
              ? "–"
              : `${summary.completionRate} %`}
          </dd>
        </div>
      </dl>

      <section
        aria-labelledby="groups-heading"
        className={reportStyles.reports}
      >
        <div className={reportStyles.sectionHeading}>
          <div>
            <h2 id="groups-heading">
              Fordelt på{" "}
              {GROUP_LABEL[filters.groupBy].toLocaleLowerCase("nb-NO")}
            </h2>
          </div>
          <nav aria-label="Fordel på" className={styles.groupTabs}>
            {(Object.keys(GROUP_LABEL) as GroupBy[]).map((groupBy) => (
              <Link
                aria-current={groupBy === filters.groupBy ? "true" : undefined}
                className={styles.groupTab}
                href={href(filters, { groupBy })}
                key={groupBy}
              >
                {GROUP_LABEL[groupBy]}
              </Link>
            ))}
          </nav>
        </div>
        {groups.length ? (
          <div className={reportStyles.tableScroll}>
            <table className={`ds-table ${reportStyles.statsTable}`}>
              <thead>
                <tr>
                  <th scope="col">{GROUP_LABEL[filters.groupBy]}</th>
                  <th scope="col">Påmeldinger</th>
                  <th scope="col">Fullført</th>
                  <th scope="col">Ikke fullført</th>
                  {filters.status === "trukket" ? (
                    <th scope="col">Sluttet</th>
                  ) : null}
                  <th scope="col">Andel fullført</th>
                </tr>
              </thead>
              <tbody>
                {groups.map((group) => {
                  const next = drillDown(filters, group);
                  return (
                    <tr
                      className={next ? "nivaa-click-row" : undefined}
                      key={group.key}
                    >
                      <th scope="row">
                        {next ? (
                          <Link
                            className="nivaa-click-link"
                            href={href(filters, next)}
                          >
                            {group.key}
                          </Link>
                        ) : (
                          group.key
                        )}
                      </th>
                      <td>{group.total}</td>
                      <td>{group.completed}</td>
                      <td>{group.notCompleted}</td>
                      {filters.status === "trukket" ? (
                        <td>{group.withdrawn}</td>
                      ) : null}
                      <td>
                        <Rate value={group.completionRate} />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot>
                <tr>
                  <th scope="row">Totalt</th>
                  <td>{summary.total}</td>
                  <td>{summary.completed}</td>
                  <td>{summary.notCompleted}</td>
                  {filters.status === "trukket" ? (
                    <td>{summary.withdrawn}</td>
                  ) : null}
                  <td>
                    <Rate value={summary.completionRate} />
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        ) : (
          <p className={reportStyles.empty}>Ingen deltakere passer filteret.</p>
        )}
      </section>

      <section aria-labelledby="list-heading" className={reportStyles.reports}>
        <div className={reportStyles.sectionHeading}>
          <div>
            <h2 id="list-heading">Deltakere</h2>
            <p>
              {selected.length > LIST_LIMIT
                ? `Viser de første ${LIST_LIMIT} av ${selected.length}. Snevre inn filteret for å se resten.`
                : `${selected.length}`}
            </p>
          </div>
        </div>
        {listed.length ? (
          <div className={reportStyles.tableScroll}>
            <table
              className={`ds-table ${reportStyles.statsTable} ${styles.listTable}`}
            >
              <thead>
                <tr>
                  <th scope="col">Navn</th>
                  <th scope="col">Kurs</th>
                  <th scope="col">År</th>
                  <th scope="col">Status</th>
                  <th scope="col">Kontakt</th>
                  <th scope="col">Klubb</th>
                </tr>
              </thead>
              <tbody>
                {listed.map((entry) => (
                  <tr className="nivaa-click-row" key={entry.enrollmentId}>
                    <th scope="row">
                      <Link
                        className="nivaa-click-link"
                        href={
                          entry.state === "withdrawn"
                            ? `/admin/courses/${entry.courseRunId}#deltaker-${entry.enrollmentId}`
                            : `/admin/courses/${entry.courseRunId}/deltaker/${entry.enrollmentId}`
                        }
                      >
                        {entry.name}
                      </Link>
                    </th>
                    <td>
                      {entry.courseLabel.startsWith(LEVEL_LABEL[entry.level])
                        ? entry.courseLabel
                        : `${LEVEL_LABEL[entry.level]} ${entry.courseLabel}`}
                    </td>
                    <td>{entry.year}</td>
                    <td>
                      <span className={styles.state} data-state={entry.state}>
                        {/* Prosenten sier at noe gjenstår; ordet ville stått
                            på nesten hver rad. */}
                        {entry.state === "not_completed" ? (
                          <>
                            <span className="nivaa-sr-only">
                              {STATE_LABEL[entry.state]}:{" "}
                            </span>
                            {entry.progress} %
                          </>
                        ) : (
                          STATE_LABEL[entry.state]
                        )}
                      </span>
                      {entry.completedOn
                        ? ` · ${formatDate(entry.completedOn)}`
                        : null}
                    </td>
                    <td className={styles.contact}>
                      {entry.email ? (
                        <a href={`mailto:${entry.email}`}>{entry.email}</a>
                      ) : (
                        "Slettet"
                      )}
                      {entry.phone ? (
                        <a href={`tel:${entry.phone.replace(/\s+/g, "")}`}>
                          {entry.phone}
                        </a>
                      ) : null}
                    </td>
                    <td>{entry.club || "–"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : null}
      </section>
    </main>
  );
}
