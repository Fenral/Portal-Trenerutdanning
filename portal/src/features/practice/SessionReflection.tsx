import { randomUUID } from "node:crypto";

import { saveSessionReflectionAction } from "@/app/student/practice/actions";

import {
  formatMinutes,
  type PracticePlan,
  type PracticePlanEntry,
} from "./plan-model";

import styles from "./PracticePlan.module.css";

/**
 * Planlegging og evaluering på økta (Sivert 2026-12-20).
 *
 * Feltene brukes både i «Før en økt»-skjemaet og på hver økt i lista, så
 * deltakeren kan skrive planen før økta og evalueringen etterpå.
 */
export function ReflectionFields({
  plan = "",
  evaluation = "",
  planningMinutes = 0,
}: Readonly<{
  plan?: string;
  evaluation?: string;
  /** Tid som allerede er ført. Tiden kan legges til én gang, ikke endres. */
  planningMinutes?: number;
}>) {
  return (
    <div className={styles.reflectionFields}>
      <input name="planningIdempotencyKey" type="hidden" value={randomUUID()} />
      <label>
        <span>Plan</span>
        <textarea
          defaultValue={plan}
          maxLength={4000}
          name="plan"
          placeholder="Mål for økta, opplegg og øvelser."
          rows={3}
        />
      </label>
      <label>
        <span>Evaluering</span>
        <textarea
          defaultValue={evaluation}
          maxLength={4000}
          name="evaluation"
          placeholder="Hva gikk bra, hva tar du med deg til neste økt?"
          rows={3}
        />
      </label>
      {planningMinutes > 0 ? (
        <p className={styles.reflectionTime}>
          Tid til planlegging og evaluering:{" "}
          <strong>{formatMinutes(planningMinutes)}</strong> ført.
        </p>
      ) : (
        <fieldset className={styles.reflectionDuration}>
          <legend>Tid brukt på planlegging og evaluering (valgfritt)</legend>
          <label>
            <span>Timer</span>
            <input
              inputMode="numeric"
              max="24"
              min="0"
              name="planningHours"
              placeholder="0"
              type="number"
            />
          </label>
          <label>
            <span>Min</span>
            <input
              inputMode="numeric"
              max="59"
              min="0"
              name="planningMinutePart"
              placeholder="0"
              step="5"
              type="number"
            />
          </label>
        </fieldset>
      )}
    </div>
  );
}

function summaryText(entry: PracticePlanEntry, planningMinutes: number) {
  const parts = [
    entry.plan ? "Plan" : null,
    entry.evaluation ? "Evaluering" : null,
    planningMinutes > 0 ? formatMinutes(planningMinutes) : null,
  ].filter(Boolean);
  return parts.length > 0 ? parts.join(" · ") : null;
}

export function SessionReflection({
  editable,
  entry,
  plan,
  planningMinutes,
}: Readonly<{
  editable: boolean;
  entry: PracticePlanEntry;
  plan: Pick<PracticePlan, "activityId" | "enrollmentId" | "courseRunId">;
  planningMinutes: number;
}>) {
  const filled = summaryText(entry, planningMinutes);
  if (!editable && !filled) return null;

  return (
    <details className={styles.reflection}>
      <summary>
        <span>Planlegging og evaluering</span>
        <span
          className={styles.reflectionState}
          data-filled={filled ? "true" : "false"}
        >
          {filled ?? "Ikke lagt inn"}
        </span>
      </summary>
      {editable ? (
        <form action={saveSessionReflectionAction}>
          <input name="activityId" type="hidden" value={plan.activityId} />
          <input name="enrollmentId" type="hidden" value={plan.enrollmentId} />
          <input name="courseRunId" type="hidden" value={plan.courseRunId} />
          <input name="entryId" type="hidden" value={entry.id} />
          <ReflectionFields
            evaluation={entry.evaluation ?? ""}
            plan={entry.plan ?? ""}
            planningMinutes={planningMinutes}
          />
          <div>
            <button
              className="nivaa-button nivaa-button--secondary"
              type="submit"
            >
              Lagre
            </button>
          </div>
        </form>
      ) : (
        <ReflectionText entry={entry} />
      )}
    </details>
  );
}

/** Bare lesing: deltakeren etter innsending, og kurslæreren. */
export function ReflectionText({
  entry,
}: Readonly<{ entry: Pick<PracticePlanEntry, "plan" | "evaluation"> }>) {
  if (!entry.plan && !entry.evaluation) return null;
  return (
    <dl className={styles.reflectionText}>
      {entry.plan ? (
        <div>
          <dt>Plan</dt>
          <dd>{entry.plan}</dd>
        </div>
      ) : null}
      {entry.evaluation ? (
        <div>
          <dt>Evaluering</dt>
          <dd>{entry.evaluation}</dd>
        </div>
      ) : null}
    </dl>
  );
}
