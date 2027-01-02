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
import type { PracticeAttestor } from "./attestor-data";
import { PrintButton } from "./PrintButton";
import { PracticeDecisionNote } from "./PracticeDecisionNote";
import { ReflectionText } from "./SessionReflection";
import {
  formatConfirmationDate,
  practiceStage,
  practiceStageLabels,
  type SupervisorStatus,
} from "./supervisor-link";

import styles from "./PracticeReport.module.css";

/**
 * Praksisrapporten til kurslærer og administrator: status, mentoren, kravene
 * og øktene. Mentoren godkjenner; administrator kan avgjøre selv (decision).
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
  done: "success",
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

export function PracticeReport({
  plan,
  courseLabel,
  studentHref,
  attempt,
  notice,
  status,
  mentorPanel,
  adminDecision = null,
  attestorsByEntry,
}: Readonly<{
  plan: PracticePlan;
  /** For eksempel «Trener 2 · 2026». */
  courseLabel?: string | null;
  /** Deltakersiden navnet lenker til. */
  studentHref?: string;
  /** Hvilket av de tre forsøkene deltakeren er på, med fristen. */
  attempt: ActivityAttempt | null;
  notice?: ReactNode;
  /** Mentoren, om praksisen ligger hos hen, og det siste svaret. */
  status: SupervisorStatus;
  /** Navn og kontaktinfo, med mulighet til å bytte. */
  mentorPanel: ReactNode;
  /** Administrator godkjenner eller underkjenner selv. */
  adminDecision?: ReactNode;
  /** Kontaktpersoner deltakeren har ført på øktene. */
  attestorsByEntry: ReadonlyMap<string, readonly PracticeAttestor[]>;
}>) {
  const summary = summarizePlan(plan);
  const requirementById = new Map(plan.requirements.map((r) => [r.id, r]));
  const mandatory = plan.requirements.filter((r) => r.kind === "mandatory");
  const chosen = plan.requirements.filter(
    (r) => r.kind === "elective" && r.chosen,
  );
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

  const stage = practiceStage({
    submissionStatus: plan.submissionStatus,
    signoffPending: status.signoffPending,
    ready: summary.readyToSubmit,
  });
  const hasRequirements = plan.requirements.length > 0;

  const rows = (list: readonly PracticeRequirement[]) =>
    list.map((requirement) => {
      const amount = requirementAmount(requirement);
      const state = requirementState(requirement);
      return (
        <tr data-state={state} key={requirement.id}>
          <th scope="row">
            {requirement.title}
            {requirement.submittedNote ? (
              <span className={styles.amountSub}>
                {requirement.submittedNote}
              </span>
            ) : null}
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
        data-tone={
          stage === "approved" ? "done" : stage === "open" ? "open" : "review"
        }
      >
        <div className={styles.statusText}>
          <h2 id="status-tittel">{practiceStageLabels[stage]}</h2>
          {status.signoffPending && status.activeLink ? (
            <p>Sendt {formatConfirmationDate(status.activeLink.createdAt)}</p>
          ) : null}
        </div>
        <ul
          aria-label="Vilkår for å sende praksisen"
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
          {hasRequirements ? (
            <>
              <Criterion
                label="Obligatorisk"
                met={summary.mandatoryDone >= summary.mandatoryCount}
                value={`${summary.mandatoryDone} av ${summary.mandatoryCount}`}
              />
              <Criterion
                label="Valgfritt"
                met={summary.electivesDone >= summary.electivesRequired}
                value={`${summary.electivesDone} av ${summary.electivesRequired}`}
              />
            </>
          ) : null}
        </ul>
      </section>

      <section aria-labelledby="mentor-tittel" className={styles.block}>
        <h2 id="mentor-tittel">Kontaktperson</h2>
        {status.decision && !status.signoffPending ? (
          <PracticeDecisionNote decision={status.decision} />
        ) : null}
        {mentorPanel}
        {adminDecision}
      </section>

      {hasRequirements ? (
        <section aria-labelledby="krav-tittel" className={styles.block}>
          <h2 id="krav-tittel">Arbeidskrav</h2>
          <table
            className={`ds-table ${styles.table} ${styles.requirementsTable}`}
          >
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
      ) : null}

      <section aria-labelledby="okter-tittel" className={styles.block}>
        <h2 id="okter-tittel">
          Økter
          <span className={styles.count}>{logRows.length}</span>
        </h2>
        {logRows.length > 0 ? (
          <table className={`ds-table ${styles.table} ${styles.log}`}>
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
                      <ReflectionText entry={entry} />
                      {(attestorsByEntry.get(entry.id) ?? []).map(
                        (attestor) => (
                          <span className={styles.amountSub} key={attestor.id}>
                            {attestor.fullName},{" "}
                            <a href={`tel:${attestor.mobile}`}>
                              {attestor.mobile}
                            </a>
                            ,{" "}
                            <a href={`mailto:${attestor.email}`}>
                              {attestor.email}
                            </a>
                          </span>
                        ),
                      )}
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
