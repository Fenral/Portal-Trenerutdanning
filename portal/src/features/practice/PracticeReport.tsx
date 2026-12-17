import type { ReactNode } from "react";

import {
  countedMinutes,
  deadlineState,
  formatHours,
  formatMinutes,
  requirementState,
  requirementStateLabels,
  summarizePlan,
  type PracticePlan,
  type PracticeRequirement,
} from "./plan-model";
import { PrintButton } from "./PrintButton";

import styles from "./PracticeReport.module.css";

/**
 * Praksisrapporten: det kurslæreren (og senere veilederen) ser når en
 * deltakers praksis skal vurderes. Én side med status, kravene, øktene og
 * vurderingsskjema for krav som er sendt inn.
 */

const shortDate = new Intl.DateTimeFormat("nb-NO", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "Europe/Oslo",
});

const longDate = new Intl.DateTimeFormat("nb-NO", {
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: "Europe/Oslo",
});

function asDate(value: string): Date {
  return new Date(`${value.slice(0, 10)}T12:00:00Z`);
}

function Pill({ requirement }: Readonly<{ requirement: PracticeRequirement }>) {
  const state = requirementState(requirement);
  return (
    <span className={styles.pill} data-state={state}>
      {state === "approved" ? <span aria-hidden="true">✓ </span> : null}
      {requirementStateLabels[state]}
    </span>
  );
}

function requirementAmount(
  requirement: PracticeRequirement,
): Readonly<{ main: string; sub: string | null }> {
  const logged = requirement.deliveryMinutes + requirement.planningMinutes;
  const sessions = `${requirement.entryCount} ${requirement.entryCount === 1 ? "økt" : "økter"}`;
  if (requirement.minMinutes) {
    return {
      main: `${formatHours(countedMinutes(requirement))} av ${formatHours(requirement.minMinutes)} t`,
      sub: `${sessions} · planlegging ${formatMinutes(requirement.planningMinutes)}`,
    };
  }
  return {
    main: requirement.entryCount === 0 ? "Ingen økter" : sessions,
    sub: requirement.entryCount === 0 ? null : formatMinutes(logged),
  };
}

export type ReviewFormRenderer = (
  requirement: PracticeRequirement,
) => ReactNode;

export function PracticeReport({
  plan,
  courseLabel,
  today,
  notice,
  reviewForm,
}: Readonly<{
  plan: PracticePlan;
  /** For eksempel «Trener 2 · 2026». */
  courseLabel?: string | null;
  /** YYYY-MM-DD, for fristen. */
  today: string;
  notice?: ReactNode;
  /** Skjemaet for å godkjenne eller sende tilbake et innsendt krav. */
  reviewForm?: ReviewFormRenderer;
}>) {
  const summary = summarizePlan(plan);
  const deadline = deadlineState(plan, today);
  const requirementById = new Map(plan.requirements.map((r) => [r.id, r]));
  const mandatory = plan.requirements.filter((r) => r.kind === "mandatory");
  const chosen = plan.requirements.filter(
    (r) => r.kind === "elective" && r.chosen,
  );
  const notChosen = plan.requirements.filter(
    (r) => r.kind === "elective" && !r.chosen,
  );
  const toReview = plan.requirements.filter((r) => r.status === "submitted");
  const minimum = summary.minimum;
  const total = summary.totalMinutes;
  const scale = Math.max(plan.requiredMinutes, total);
  const minimumShare = minimum
    ? Math.min(summary.minimumCounted, scale) / scale
    : 0;
  const otherShare = Math.max(0, total - summary.minimumCounted) / scale;
  const markerAt = minimum?.minMinutes ? minimum.minMinutes / scale : null;
  const deliveryTotal = plan.entries
    .filter((entry) => entry.category === "delivery")
    .reduce((sum, entry) => sum + entry.minutes, 0);
  const entries = [...plan.entries].sort((a, b) =>
    a.occurredOn === b.occurredOn
      ? a.createdAt.localeCompare(b.createdAt)
      : a.occurredOn.localeCompare(b.occurredOn),
  );

  const overall = summary.readyToSubmit
    ? plan.submissionStatus?.startsWith("approved")
      ? { tone: "done", title: "Praksisen er godkjent" }
      : { tone: "ready", title: "Alle krav er oppfylt" }
    : toReview.length > 0
      ? {
          tone: "review",
          title:
            toReview.length === 1
              ? "1 krav venter på din vurdering"
              : `${toReview.length} krav venter på din vurdering`,
        }
      : { tone: "open", title: "Praksisen er ikke ferdig" };

  const rows = (list: readonly PracticeRequirement[]) =>
    list.map((requirement) => {
      const amount = requirementAmount(requirement);
      const state = requirementState(requirement);
      return (
        <tr data-state={state} key={requirement.id}>
          <th scope="row">
            {state === "submitted" ? (
              <a href={`#krav-${requirement.id}`}>{requirement.title}</a>
            ) : (
              requirement.title
            )}
          </th>
          <td>
            <span className={styles.amount}>{amount.main}</span>
            {amount.sub ? (
              <span className={styles.amountSub}>{amount.sub}</span>
            ) : null}
          </td>
          <td>
            <Pill requirement={requirement} />
          </td>
          <td className={styles.when}>
            {requirement.statusAt
              ? shortDate.format(new Date(requirement.statusAt))
              : "–"}
          </td>
        </tr>
      );
    });

  return (
    <article className={styles.report}>
      <header className={styles.head}>
        <div>
          <p className={styles.eyebrow}>
            Praksisrapport
            {courseLabel ? ` · ${courseLabel}` : ""} · {plan.activityTitle}
          </p>
          <h1>{plan.studentName ?? "Deltaker"}</h1>
          <dl className={styles.meta}>
            {plan.supervisor ? (
              <div>
                <dt>Veileder</dt>
                <dd>
                  {plan.supervisor.fullName}
                  {plan.supervisor.roleTitle
                    ? `, ${plan.supervisor.roleTitle}`
                    : ""}
                  {plan.supervisor.clubName
                    ? `, ${plan.supervisor.clubName}`
                    : ""}
                </dd>
              </div>
            ) : (
              <div>
                <dt>Veileder</dt>
                <dd>Ikke oppgitt</dd>
              </div>
            )}
            {deadline ? (
              <div data-state={deadline.state}>
                <dt>
                  {deadline.state === "open"
                    ? "Frist"
                    : "Fristen er passert, neste godkjenning"}
                </dt>
                <dd>{longDate.format(asDate(deadline.date))}</dd>
              </div>
            ) : null}
          </dl>
        </div>
        <PrintButton />
      </header>

      {notice}

      <section
        aria-labelledby="status-tittel"
        className={styles.status}
        data-tone={overall.tone}
      >
        <div className={styles.statusText}>
          <h2 id="status-tittel">{overall.title}</h2>
          {summary.missing.length > 0 ? (
            <p>
              Før praksisen kan godkjennes mangler: {summary.missing.join(", ")}
              .
            </p>
          ) : (
            <p>
              Timene er ført og alle krav er godkjent. Hele praksisen kan
              godkjennes.
            </p>
          )}
        </div>
        <dl className={styles.figures}>
          <div>
            <dt>Timer totalt</dt>
            <dd>
              <strong>{formatHours(total)}</strong> av{" "}
              {formatHours(plan.requiredMinutes)}
            </dd>
          </div>
          {minimum?.minMinutes ? (
            <div>
              <dt>{minimum.title}, minimum</dt>
              <dd>
                <strong>{formatHours(summary.minimumCounted)}</strong> av{" "}
                {formatHours(minimum.minMinutes)}
              </dd>
            </div>
          ) : null}
          <div>
            <dt>Obligatoriske</dt>
            <dd>
              <strong>{summary.mandatoryApproved}</strong> av{" "}
              {summary.mandatoryCount} godkjent
            </dd>
          </div>
          <div>
            <dt>Valgfrie</dt>
            <dd>
              <strong>{summary.electivesApproved}</strong> av{" "}
              {summary.electivesRequired} godkjent
            </dd>
          </div>
        </dl>
        <div className={styles.barWrap}>
          <div
            aria-label={`${formatHours(total)} av ${formatHours(plan.requiredMinutes)} timer ført`}
            className={styles.bar}
            role="img"
          >
            <span
              className={styles.barMinimum}
              style={{ width: `${minimumShare * 100}%` }}
            />
            <span
              className={styles.barOther}
              style={{ width: `${otherShare * 100}%` }}
            />
            {markerAt !== null ? (
              <span
                aria-hidden="true"
                className={styles.marker}
                style={{ left: `${markerAt * 100}%` }}
              />
            ) : null}
          </div>
          <ul className={styles.legend}>
            {minimum ? (
              <li>
                <span className={styles.swatchMinimum} />
                {minimum.title}
              </li>
            ) : null}
            <li>
              <span className={styles.swatchOther} />
              Andre krav og annen praksis
            </li>
            {markerAt !== null ? (
              <li>
                <span className={styles.swatchMarker} />
                Minimum for {minimum?.title.toLowerCase()}
              </li>
            ) : null}
          </ul>
        </div>
      </section>

      <section aria-labelledby="krav-tittel" className={styles.block}>
        <h2 id="krav-tittel">Arbeidskrav</h2>
        <table className={styles.table}>
          <thead>
            <tr>
              <th scope="col">Krav</th>
              <th scope="col">Ført</th>
              <th scope="col">Status</th>
              <th scope="col">Sist endret</th>
            </tr>
          </thead>
          <tbody>
            <tr className={styles.groupRow}>
              <th colSpan={4} scope="rowgroup">
                Obligatorisk · {summary.mandatoryApproved} av{" "}
                {summary.mandatoryCount} godkjent
              </th>
            </tr>
            {rows(mandatory)}
            <tr className={styles.groupRow}>
              <th colSpan={4} scope="rowgroup">
                Valgt av deltakeren · minst {plan.electivesRequired} må
                godkjennes
              </th>
            </tr>
            {chosen.length > 0 ? (
              rows(chosen)
            ) : (
              <tr>
                <td className={styles.emptyCell} colSpan={4}>
                  Deltakeren har ikke valgt noen krav ennå.
                </td>
              </tr>
            )}
          </tbody>
        </table>
        {notChosen.length > 0 ? (
          <p className={styles.note}>
            Ikke valgt: {notChosen.map((r) => r.title).join(", ")}.
          </p>
        ) : null}
      </section>

      {toReview.length > 0 ? (
        <section aria-labelledby="vurdering-tittel" className={styles.block}>
          <h2 id="vurdering-tittel">Til vurdering</h2>
          {toReview.map((requirement) => {
            const own = entries.filter(
              (entry) => entry.requirementId === requirement.id,
            );
            return (
              <div
                className={styles.review}
                id={`krav-${requirement.id}`}
                key={requirement.id}
              >
                <div className={styles.reviewHead}>
                  <h3>
                    {requirement.title}
                    <span className={styles.kind}>
                      {requirement.kind === "mandatory"
                        ? "Obligatorisk"
                        : "Valgfritt"}
                    </span>
                  </h3>
                  {requirement.statusAt ? (
                    <span className={styles.when}>
                      Sendt inn{" "}
                      {shortDate.format(new Date(requirement.statusAt))}
                    </span>
                  ) : null}
                </div>
                <p className={styles.criteria}>
                  <strong>Kravet: </strong>
                  {requirement.description}
                </p>
                {requirement.submittedNote ? (
                  <blockquote className={styles.studentNote}>
                    <strong>Fra deltakeren:</strong> {requirement.submittedNote}
                  </blockquote>
                ) : null}
                <ul className={styles.reviewEntries}>
                  {own.map((entry) => (
                    <li key={entry.id}>
                      <span className={styles.when}>
                        {shortDate.format(asDate(entry.occurredOn))}
                      </span>
                      <span>
                        {entry.theme}
                        <small>
                          {entry.targetGroup ?? "Målgruppe ikke oppgitt"}
                          {entry.category === "planning"
                            ? " · Planlegging og evaluering"
                            : ""}
                        </small>
                      </span>
                      <strong>{formatMinutes(entry.minutes)}</strong>
                    </li>
                  ))}
                </ul>
                {reviewForm ? reviewForm(requirement) : null}
              </div>
            );
          })}
        </section>
      ) : null}

      <section aria-labelledby="okter-tittel" className={styles.block}>
        <h2 id="okter-tittel">
          Praksislogg
          <span className={styles.count}>
            {entries.length} økter · {formatHours(total)} t
          </span>
        </h2>
        <table className={`${styles.table} ${styles.log}`}>
          <thead>
            <tr>
              <th scope="col">Dato</th>
              <th scope="col">Tema</th>
              <th scope="col">Målgruppe</th>
              <th scope="col">Hører til</th>
              <th className={styles.num} scope="col">
                Tid
              </th>
            </tr>
          </thead>
          <tbody>
            {entries.map((entry) => {
              const requirement = entry.requirementId
                ? requirementById.get(entry.requirementId)
                : undefined;
              return (
                <tr key={entry.id}>
                  <td className={styles.when}>
                    {shortDate.format(asDate(entry.occurredOn))}
                  </td>
                  <td>
                    {entry.theme}
                    {entry.category === "planning" ? (
                      <span className={styles.planning}>Planlegging</span>
                    ) : null}
                  </td>
                  <td>{entry.targetGroup ?? "–"}</td>
                  <td>{requirement?.title ?? "Annen praksis"}</td>
                  <td className={styles.num}>{formatMinutes(entry.minutes)}</td>
                </tr>
              );
            })}
          </tbody>
          <tfoot>
            <tr>
              <th colSpan={2} scope="row">
                Sum · ledet {formatHours(deliveryTotal)} t, planlegging og
                evaluering {formatHours(total - deliveryTotal)} t
              </th>
              <td />
              <td />
              <td className={styles.num}>{formatHours(total)} t</td>
            </tr>
          </tfoot>
        </table>
      </section>
    </article>
  );
}
