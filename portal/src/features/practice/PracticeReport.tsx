import Link from "next/link";
import type { ReactNode } from "react";

import { Status, type StatusTone } from "@/components/ui/Status";
import {
  attemptLabel,
  type ActivityAttempt,
} from "@/features/assessment/attempts";

import {
  countedMinutes,
  formatHours,
  formatMinutes,
  requirementState,
  requirementStateLabels,
  sessionRows,
  summarizePlan,
  type PracticePlan,
  type PracticeRequirement,
  type RequirementState,
} from "./plan-model";
import { PrintButton } from "./PrintButton";
import { ReflectionText } from "./SessionReflection";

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

const stateTones: Readonly<Record<RequirementState, StatusTone>> = {
  approved: "success",
  submitted: "info",
  revision_required: "warning",
  in_progress: "neutral",
  not_started: "neutral",
  not_chosen: "neutral",
};

function RequirementStatus({
  requirement,
}: Readonly<{ requirement: PracticeRequirement }>) {
  const state = requirementState(requirement);
  return (
    <Status tone={stateTones[state]}>{requirementStateLabels[state]}</Status>
  );
}

/** Ett vilkår for at hele praksisen kan godkjennes. */
function Criterion({
  met,
  label,
  value,
}: Readonly<{ met: boolean; label: string; value: string }>) {
  return (
    <li data-met={met ? "true" : "false"}>
      <svg
        aria-hidden="true"
        className={styles.criterionIcon}
        viewBox="0 0 20 20"
      >
        {met ? (
          <path d="M4.5 10.2 8 13.5 15.5 5.8" />
        ) : (
          <circle cx="10" cy="10" r="6.5" />
        )}
      </svg>
      <span className={styles.criterionLabel}>
        {label}
        <span className={styles.visuallyHidden}>
          {met ? ", oppfylt" : ", ikke oppfylt"}
        </span>
      </span>
      <span className={styles.criterionValue}>{value}</span>
    </li>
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
      sub: requirement.entryCount > 0 ? sessions : null,
    };
  }
  return {
    main: requirement.entryCount === 0 ? "" : sessions,
    sub: requirement.entryCount === 0 ? null : formatMinutes(logged),
  };
}

export type ReviewFormRenderer = (
  requirement: PracticeRequirement,
) => ReactNode;

export function PracticeReport({
  plan,
  courseLabel,
  studentHref,
  attempt,
  notice,
  reviewForm,
  supervisorSection,
  supervisorNote,
  observedEntryId = null,
}: Readonly<{
  plan: PracticePlan;
  /** For eksempel «Trener 2 · 2026». */
  courseLabel?: string | null;
  /** Deltakersiden navnet lenker til. */
  studentHref?: string;
  /** Hvilket av de tre forsøkene deltakeren er på, med fristen. */
  attempt: ActivityAttempt | null;
  notice?: ReactNode;
  /** Skjemaet for å godkjenne eller sende tilbake et innsendt krav. */
  reviewForm?: ReviewFormRenderer;
  /** Veileder i klubben: hvem, lenke og bekreftelse. */
  supervisorSection?: ReactNode;
  /** Kort merke ved hvert krav til vurdering når veilederen har bekreftet. */
  supervisorNote?: ReactNode;
  /** Økta veilederen oppga at hun observerte. */
  observedEntryId?: string | null;
}>) {
  const summary = summarizePlan(plan);
  const requirementById = new Map(plan.requirements.map((r) => [r.id, r]));
  const mandatory = plan.requirements.filter((r) => r.kind === "mandatory");
  const chosen = plan.requirements.filter(
    (r) => r.kind === "elective" && r.chosen,
  );
  const toReview = plan.requirements.filter((r) => r.status === "submitted");
  const minimum = summary.minimum;
  const total = summary.totalMinutes;
  const deliveryTotal = plan.entries
    .filter((entry) => entry.category === "delivery")
    .reduce((sum, entry) => sum + entry.minutes, 0);
  const entries = [...plan.entries].sort((a, b) =>
    a.occurredOn === b.occurredOn
      ? a.createdAt.localeCompare(b.createdAt)
      : a.occurredOn.localeCompare(b.occurredOn),
  );
  // Planlegging som hører til en økt vises på økta (Sivert 2026-12-20).
  const logRows = sessionRows(entries);

  const overall = summary.readyToSubmit
    ? plan.submissionStatus?.startsWith("approved")
      ? {
          tone: "done",
          title: "Godkjent",
        }
      : {
          tone: "ready",
          title: "Klar til godkjenning",
        }
    : toReview.length > 0
      ? {
          tone: "review",
          title: `${toReview.length} til vurdering`,
        }
      : {
          tone: "open",
          title: "Underveis",
        };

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
            {stateTones[state] === "neutral" ? (
              <span className="nivaa-sr-only">
                {requirementStateLabels[state]}
              </span>
            ) : (
              <RequirementStatus requirement={requirement} />
            )}
          </td>
          <td className={styles.when}>
            {requirement.statusAt
              ? shortDate.format(new Date(requirement.statusAt))
              : null}
          </td>
        </tr>
      );
    });

  return (
    <article className={styles.report}>
      <header className={styles.head}>
        <div>
          <h1>
            {studentHref ? (
              <Link href={studentHref}>{plan.studentName ?? "Deltaker"}</Link>
            ) : (
              (plan.studentName ?? "Deltaker")
            )}
          </h1>
          <dl className={styles.meta}>
            {courseLabel ? (
              <div>
                <dt>Kurs</dt>
                <dd>{courseLabel}</dd>
              </div>
            ) : null}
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
            ) : null}
            {attempt ? (
              <div data-state={attempt.exhausted ? "passed" : "open"}>
                <dt>{attemptLabel(attempt)}</dt>
                <dd>{longDate.format(new Date(attempt.deadline))}</dd>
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
        </div>
        <ul
          aria-label="Vilkår for å godkjenne hele praksisen"
          className={styles.conditions}
        >
          <Criterion
            label="Timer"
            met={total >= plan.requiredMinutes}
            value={`${formatHours(total)} av ${formatHours(plan.requiredMinutes)} t`}
          />
          {minimum?.minMinutes ? (
            <Criterion
              label={minimum.title}
              met={summary.minimumCounted >= minimum.minMinutes}
              value={`${formatHours(summary.minimumCounted)} av ${formatHours(minimum.minMinutes)} t`}
            />
          ) : null}
          <Criterion
            label="Obligatorisk"
            met={summary.mandatoryApproved >= summary.mandatoryCount}
            value={`${summary.mandatoryApproved} av ${summary.mandatoryCount}`}
          />
          <Criterion
            label="Valgfritt"
            met={summary.electivesApproved >= summary.electivesRequired}
            value={`${summary.electivesApproved} av ${summary.electivesRequired}`}
          />
        </ul>
      </section>

      <section aria-labelledby="krav-tittel" className={styles.block}>
        <h2 id="krav-tittel">Arbeidskrav</h2>
        <table className={`${styles.table} ${styles.requirementsTable}`}>
          <thead>
            <tr>
              <th scope="col">Krav</th>
              <th scope="col">Ført</th>
              <th scope="col">Status</th>
              <th scope="col">Dato</th>
            </tr>
          </thead>
          <tbody>
            <tr className={styles.groupRow}>
              <th colSpan={4} scope="rowgroup">
                Obligatorisk
              </th>
            </tr>
            {rows(mandatory)}
            <tr className={styles.groupRow}>
              <th colSpan={4} scope="rowgroup">
                Valgfritt
              </th>
            </tr>
            {chosen.length > 0 ? (
              rows(chosen)
            ) : (
              <tr>
                <td className={styles.emptyCell} colSpan={4}>
                  Ingen valgt ennå
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </section>

      {supervisorSection ? (
        <section aria-labelledby="veileder-tittel" className={styles.block}>
          <h2 id="veileder-tittel">Veileder</h2>
          {supervisorSection}
        </section>
      ) : null}

      {toReview.length > 0 ? (
        <section aria-labelledby="vurdering-tittel" className={styles.block}>
          <h2 id="vurdering-tittel">Til vurdering</h2>
          {toReview.map((requirement) => {
            const own = logRows.filter(
              ({ entry }) => entry.requirementId === requirement.id,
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
                <p className={styles.criteria}>{requirement.description}</p>
                {requirement.submittedNote ? (
                  <blockquote className={styles.studentNote}>
                    {requirement.submittedNote}
                  </blockquote>
                ) : null}
                <ul className={styles.reviewEntries}>
                  {own.map(({ entry, planningMinutes }) => (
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
                          {planningMinutes > 0
                            ? ` · + ${formatMinutes(planningMinutes)} planlegging`
                            : ""}
                        </small>
                        <ReflectionText entry={entry} />
                      </span>
                      <strong>{formatMinutes(entry.minutes)}</strong>
                    </li>
                  ))}
                </ul>
                {supervisorNote ?? null}
                {reviewForm ? reviewForm(requirement) : null}
              </div>
            );
          })}
        </section>
      ) : null}

      <section aria-labelledby="okter-tittel" className={styles.block}>
        <h2 id="okter-tittel">
          Økter
          <span className={styles.count}>{logRows.length}</span>
        </h2>
        {logRows.length > 0 ? (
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
              {logRows.map(({ entry, planningMinutes }) => {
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
                      {entry.id === observedEntryId ? (
                        <span className={styles.planning}>
                          Observert av veileder
                        </span>
                      ) : null}
                      <ReflectionText entry={entry} />
                    </td>
                    <td>{entry.targetGroup ?? "–"}</td>
                    <td>{requirement?.title ?? "Annen praksis"}</td>
                    <td className={styles.num}>
                      {formatMinutes(entry.minutes)}
                      {planningMinutes > 0 ? (
                        <small className={styles.planningAdd}>
                          + {formatMinutes(planningMinutes)} planl.
                        </small>
                      ) : null}
                    </td>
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
        ) : null}
      </section>
    </article>
  );
}
