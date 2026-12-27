import { randomUUID } from "node:crypto";

import { Fragment, type ReactNode } from "react";

import {
  chooseElectiveAction,
  logPracticeSessionAction,
  submitRequirementAction,
} from "@/app/student/practice/actions";

import {
  canSubmitRequirement,
  countedMinutes,
  electiveRequirements,
  formatHours,
  formatMinutes,
  loggableRequirements,
  mandatoryRequirements,
  requirementState,
  requirementStateLabels,
  sessionRows,
  summarizePlan,
  type PracticePlan,
  type PracticeRequirement,
} from "./plan-model";

import { Tick } from "@/features/learning/Tick";
import { ChevronIcon } from "@/features/learning/icons";
import {
  attemptLabel,
  type ActivityAttempt,
} from "@/features/assessment/attempts";
import { countLabel } from "@/lib/plural";

import { OpenOnHash } from "@/components/ui/OpenOnHash";
import { ReflectionFields, SessionReflection } from "./SessionReflection";
import { SendWholePractice } from "./SendWholePractice";
import { SupervisorPanel } from "./SupervisorPanel";
import { wholePracticeRoute, type SupervisorStatus } from "./supervisor-link";

import styles from "./PracticePlan.module.css";

const longDate = new Intl.DateTimeFormat("nb-NO", {
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: "Europe/Oslo",
});

const shortDate = new Intl.DateTimeFormat("nb-NO", {
  day: "numeric",
  month: "short",
  timeZone: "Europe/Oslo",
});

function asDate(value: string): Date {
  return new Date(`${value.slice(0, 10)}T12:00:00Z`);
}

const notices: Readonly<Record<string, { text: string; ok: boolean }>> = {
  "session-added": { text: "Økta er lagt til.", ok: true },
  "session-added-reflection-error": {
    text: "Økta er lagt til, men planlegging og evaluering ble ikke lagret. Legg det inn på økta under.",
    ok: false,
  },
  "reflection-saved": {
    text: "Planlegging og evaluering er lagret på økta.",
    ok: true,
  },
  "reflection-error": {
    text: "Planlegging og evaluering kunne ikke lagres. Prøv igjen.",
    ok: false,
  },
  "log-locked": {
    text: "Praksisen ligger til godkjenning, og loggen kan ikke endres nå.",
    ok: false,
  },
  "elective-chosen": {
    text: "Kravet er valgt. Du kan nå føre økter på det.",
    ok: true,
  },
  "elective-removed": { text: "Kravet er fjernet fra valgene dine.", ok: true },
  "requirement-submitted": {
    text: "Kravet er sendt til godkjenning.",
    ok: true,
  },
  submitted: { text: "Hele praksisen er sendt til kurslæreren.", ok: true },
  duration: {
    text: "Skriv inn en varighet mellom 1 minutt og 24 timer.",
    ok: false,
  },
  date: { text: "Datoen kan ikke være fram i tid.", ok: false },
  "session-invalid": {
    text: "Fyll ut dato, målgruppe, varighet og tema.",
    ok: false,
  },
  "requirement-locked": {
    text: "Kravet er sendt til godkjenning eller godkjent. Før økta på et annet krav eller som annen praksis.",
    ok: false,
  },
  "elective-not-chosen": {
    text: "Velg kravet før du fører økter på det.",
    ok: false,
  },
  "choice-error": {
    text: "Valget kunne ikke endres. Et krav som er sendt inn eller godkjent kan ikke fjernes.",
    ok: false,
  },
  "requirement-minutes": {
    text: "Praksiskravet har ikke nok timer ennå.",
    ok: false,
  },
  "requirement-error": {
    text: "Kravet kunne ikke sendes inn. Prøv igjen.",
    ok: false,
  },
  "requirements-missing": {
    text: "Alle obligatoriske krav og nok valgfrie krav må være godkjent først.",
    ok: false,
  },
  incomplete: { text: "Du har ikke nok timer totalt ennå.", ok: false },
  "entry-error": {
    text: "Økta kunne ikke lagres. Kontroller feltene og prøv igjen.",
    ok: false,
  },
  "submit-error": {
    text: "Praksisen kunne ikke sendes inn. Prøv igjen.",
    ok: false,
  },
};

/** Feil fra «Før økt»: skjemaet holdes åpent så feltene kan rettes. */
const LOG_ERRORS: ReadonlySet<string> = new Set([
  "duration",
  "date",
  "session-invalid",
  "requirement-locked",
  "elective-not-chosen",
  "entry-error",
]);

function Hidden({
  plan,
}: Readonly<{
  plan: Pick<PracticePlan, "activityId" | "enrollmentId" | "courseRunId">;
}>) {
  return (
    <>
      <input name="activityId" type="hidden" value={plan.activityId} />
      <input name="enrollmentId" type="hidden" value={plan.enrollmentId} />
      <input name="courseRunId" type="hidden" value={plan.courseRunId} />
    </>
  );
}

function RequirementCard({
  footer,
  headingLevel = 3,
  plan,
  requirement,
  logOpen,
}: Readonly<{
  footer?: ReactNode;
  /** 3 rett under en h2 (obligatoriske), 4 under «Dine valg» (h3). */
  headingLevel?: 3 | 4;
  plan: PracticePlan;
  requirement: PracticeRequirement;
  logOpen: boolean;
}>) {
  const state = requirementState(requirement);
  const logged = requirement.deliveryMinutes + requirement.planningMinutes;
  const counted = countedMinutes(requirement);
  const planningCap = requirement.minMinutes
    ? Math.floor(
        (requirement.minMinutes * requirement.maxPlanningPercent) / 100,
      )
    : 0;
  const editable = logOpen && state !== "approved" && state !== "submitted";
  const Heading = headingLevel === 4 ? "h4" : "h3";

  const progress = requirement.minMinutes
    ? `${formatHours(counted)} av ${formatHours(requirement.minMinutes)} t`
    : requirement.entryCount > 0
      ? countLabel(requirement.entryCount, "økt", "økter")
      : null;

  return (
    <li className={styles.requirement} id={`krav-${requirement.id}`}>
      <details open={state === "revision_required" || undefined}>
        <summary className={styles.requirementHead}>
          <Tick done={state === "approved"} />
          <Heading>{requirement.title}</Heading>
          {state === "submitted" || state === "revision_required" ? (
            <span className={styles.pill} data-state={state}>
              {requirementStateLabels[state]}
            </span>
          ) : null}
          {progress ? (
            <span className={styles.requirementProgress}>{progress}</span>
          ) : null}
          <ChevronIcon className={styles.chevron} />
        </summary>
        <div className={styles.requirementBody}>
          {state === "revision_required" && requirement.statusNote ? (
            <p className={styles.feedback} role="note">
              {requirement.statusNote}
            </p>
          ) : null}
          <p className={styles.requirementText}>{requirement.description}</p>
          {requirement.minMinutes ? (
            <p className={styles.hint}>
              Planlegging og evaluering:{" "}
              {formatMinutes(
                Math.min(requirement.planningMinutes, planningCap),
              )}{" "}
              av maks {formatMinutes(planningCap)}
            </p>
          ) : logged > 0 ? (
            <p className={styles.hint}>{formatMinutes(logged)} ført</p>
          ) : null}
          {editable ? (
            <div className={styles.requirementActions}>
              <a
                aria-label={`Før økt: ${requirement.title}`}
                className="nivaa-button nivaa-button--secondary"
                href={`?${new URLSearchParams({ kurs: plan.courseRunId, krav: requirement.id }).toString()}#ny-okt`}
              >
                Før økt
              </a>
              {canSubmitRequirement(requirement) ? (
                <details className={styles.submitRequirement}>
                  <summary
                    aria-label={`Send til godkjenning: ${requirement.title}`}
                    className="nivaa-button nivaa-button--secondary"
                  >
                    Send
                  </summary>
                  <form action={submitRequirementAction}>
                    <Hidden plan={plan} />
                    <input
                      name="requirementId"
                      type="hidden"
                      value={requirement.id}
                    />
                    <label>
                      <span>Kommentar (valgfritt)</span>
                      <textarea
                        defaultValue={requirement.submittedNote ?? ""}
                        maxLength={4000}
                        name="note"
                        rows={3}
                      />
                    </label>
                    <button
                      className="nivaa-button nivaa-button--primary"
                      type="submit"
                    >
                      Send til godkjenning
                    </button>
                  </form>
                </details>
              ) : null}
              {footer}
            </div>
          ) : null}
        </div>
      </details>
    </li>
  );
}

function ElectiveRow({
  plan,
  requirement,
  logOpen,
}: Readonly<{
  plan: PracticePlan;
  requirement: PracticeRequirement;
  logOpen: boolean;
}>) {
  const locked =
    requirement.status === "submitted" || requirement.status === "approved";
  return (
    <li
      className={`${styles.requirement} ${styles.electiveOption}`}
      id={`krav-${requirement.id}`}
    >
      <details>
        <summary className={styles.requirementHead}>
          <h4>{requirement.title}</h4>
          <ChevronIcon className={styles.chevron} />
        </summary>
        <p className={styles.requirementText}>{requirement.description}</p>
      </details>
      {logOpen && !locked ? (
        <form action={chooseElectiveAction}>
          <Hidden plan={plan} />
          <input name="requirementId" type="hidden" value={requirement.id} />
          <input name="chosen" type="hidden" value="true" />
          <button
            aria-label={`Velg ${requirement.title}`}
            className="nivaa-button nivaa-button--secondary"
            type="submit"
          >
            Velg
          </button>
        </form>
      ) : null}
    </li>
  );
}

export function PracticePlanView({
  plan,
  notice,
  preselectRequirementId,
  supervisorStatus = null,
  today,
  attempt,
}: Readonly<{
  plan: PracticePlan;
  /** Hvilket av de tre forsøkene deltakeren er på, med fristene. */
  attempt: ActivityAttempt | null;
  notice?: string;
  preselectRequirementId?: string;
  /** Null når veilederbekreftelse ikke er tilgjengelig (migrasjonen mangler). */
  supervisorStatus?: SupervisorStatus | null;
  today: string;
}>) {
  const summary = summarizePlan(plan);
  const mandatory = mandatoryRequirements(plan);
  const electives = electiveRequirements(plan);
  const chosen = electives.filter((requirement) => requirement.chosen);
  const notChosen = electives.filter((requirement) => !requirement.chosen);
  const withTeacher =
    plan.submissionStatus !== null &&
    plan.submissionStatus !== "revision_required";
  // Loggen er også låst mens «Send hele praksisen» venter på veilederen.
  const signoffPending = supervisorStatus?.signoffPending ?? false;
  const logOpen = !withTeacher && !signoffPending;
  const finished =
    plan.submissionStatus === "approved_manual" ||
    plan.submissionStatus === "approved_auto";
  const noticeCopy = notice ? notices[notice] : undefined;
  const requirementTitle = new Map(
    plan.requirements.map((r) => [r.id, r.title]),
  );
  const chosenOrMandatory = new Set(
    plan.requirements.filter((r) => r.chosen).map((r) => r.id),
  );
  const loggable = loggableRequirements(plan);
  const lockedRequirements = new Set(
    plan.requirements
      .filter((r) => r.status === "submitted" || r.status === "approved")
      .map((r) => r.id),
  );
  const rows = sessionRows(plan.entries);
  const preselect = loggable.some((r) => r.id === preselectRequirementId)
    ? preselectRequirementId
    : "";

  const logError = notice !== undefined && LOG_ERRORS.has(notice);
  const totalPercent = Math.min(
    100,
    (summary.totalMinutes / plan.requiredMinutes) * 100,
  );

  return (
    <main className={styles.page} id="main-content" tabIndex={-1}>
      <OpenOnHash />
      <h1 className={styles.title}>Praksis</h1>

      {noticeCopy ? (
        <p
          className={styles.notice}
          data-ok={noticeCopy.ok ? "true" : "false"}
          role={noticeCopy.ok ? "status" : "alert"}
        >
          {noticeCopy.text}
        </p>
      ) : null}

      {logOpen ? (
        <details
          className={styles.form}
          id="ny-okt"
          open={Boolean(preselect) || logError || undefined}
        >
          {/* Sivert 19.12: hovedhandlingen skal synes uten å scrolle. */}
          <summary className="nivaa-button nivaa-button--primary">
            Før økt
          </summary>
          <form
            action={logPracticeSessionAction}
            className={styles.sessionForm}
          >
            <Hidden plan={plan} />
            <input name="idempotencyKey" type="hidden" value={randomUUID()} />
            <label>
              <span>Dato</span>
              <input max={today} name="occurredOn" required type="date" />
            </label>
            <label className={styles.wide}>
              <span>Hører til</span>
              <select defaultValue={preselect} name="requirementId">
                {loggable.map((requirement) => (
                  <option key={requirement.id} value={requirement.id}>
                    {requirement.title}
                  </option>
                ))}
                <option value="">Annen praksis</option>
              </select>
            </label>
            <label>
              <span>Målgruppe</span>
              <select defaultValue="" name="targetGroup" required>
                <option disabled value="">
                  Velg
                </option>
                {plan.targetGroups.map((group) => (
                  <option key={group} value={group}>
                    {group}
                  </option>
                ))}
              </select>
            </label>
            <label>
              <span>Type</span>
              <select defaultValue="delivery" name="category">
                <option value="delivery">Økt</option>
                <option value="planning">Bare planlegging</option>
              </select>
            </label>
            <div className={styles.duration}>
              <label>
                <span>Timer</span>
                <input
                  inputMode="numeric"
                  max="24"
                  min="0"
                  name="hours"
                  required
                  type="number"
                />
              </label>
              <label>
                <span>Min</span>
                <input
                  defaultValue="0"
                  inputMode="numeric"
                  max="59"
                  min="0"
                  name="minutePart"
                  required
                  step="5"
                  type="number"
                />
              </label>
            </div>
            <label className={styles.wide}>
              <span>Tema</span>
              <input
                maxLength={200}
                minLength={2}
                name="theme"
                placeholder="Putting"
                required
                type="text"
              />
            </label>
            <details className={styles.formReflection}>
              <summary>Plan og evaluering</summary>
              <ReflectionFields />
            </details>
            <div className={styles.formActions}>
              <button
                className="nivaa-button nivaa-button--primary"
                type="submit"
              >
                Lagre
              </button>
            </div>
          </form>
        </details>
      ) : null}

      <section aria-labelledby="teller" className={styles.overview}>
        <div className={styles.counter}>
          <h2 className={styles.counterValue} id="teller">
            {formatHours(summary.totalMinutes)}
            <span> av {formatHours(plan.requiredMinutes)} timer</span>
          </h2>
          <div
            aria-label={`${formatHours(summary.totalMinutes)} av ${formatHours(plan.requiredMinutes)} timer ført`}
            className={styles.bar}
            role="img"
          >
            <span style={{ width: `${totalPercent}%` }} />
          </div>
        </div>

        <dl className={styles.facts}>
          {attempt ? (
            <div data-state={attempt.exhausted ? "passed" : "open"}>
              <dt>{attemptLabel(attempt)}</dt>
              <dd>
                <strong>{longDate.format(new Date(attempt.deadline))}</strong>
                <details>
                  <summary>Alle tre fristene</summary>
                  <ol>
                    {attempt.deadlines.map((deadline) => (
                      <li key={deadline}>
                        {longDate.format(new Date(deadline))}
                      </li>
                    ))}
                  </ol>
                </details>
              </dd>
            </div>
          ) : null}
          <div>
            <dt>Veileder</dt>
            <dd>
              {supervisorStatus ? (
                <SupervisorPanel
                  activityId={plan.activityId}
                  enrollmentId={plan.enrollmentId}
                  entryCount={plan.entries.length}
                  status={supervisorStatus}
                  supervisor={plan.supervisor}
                />
              ) : plan.supervisor ? (
                <>
                  <strong>{plan.supervisor.fullName}</strong>
                  <span>
                    {[plan.supervisor.roleTitle, plan.supervisor.clubName]
                      .filter(Boolean)
                      .join(", ")}
                  </span>
                </>
              ) : (
                <span>Ikke registrert</span>
              )}
            </dd>
          </div>
        </dl>
      </section>

      <section
        aria-labelledby="obligatorisk"
        className={styles.group}
        data-kind="mandatory"
      >
        <header className={styles.groupHead}>
          <h2 id="obligatorisk">Obligatorisk</h2>
          <span className={styles.groupCount}>
            {summary.mandatoryApproved} av {summary.mandatoryCount}
          </span>
        </header>
        <ul className={styles.requirements}>
          {mandatory.map((requirement) => (
            <RequirementCard
              key={requirement.id}
              logOpen={logOpen}
              plan={plan}
              requirement={requirement}
            />
          ))}
        </ul>
      </section>

      <section
        aria-labelledby="valgfrie-tittel"
        className={styles.group}
        data-kind="elective"
        id="valgfrie"
      >
        <header className={styles.groupHead}>
          <h2 id="valgfrie-tittel">Velg {plan.electivesRequired}</h2>
          <span className={styles.groupCount}>
            {summary.electivesApproved} av {plan.electivesRequired}
          </span>
        </header>
        {chosen.length === 0 ? null : (
          <>
            <h3 className={styles.subhead}>Dine valg</h3>
            <ul className={styles.requirements}>
              {chosen.map((requirement) => (
                <RequirementCard
                  headingLevel={4}
                  footer={
                    logOpen &&
                    requirement.status !== "submitted" &&
                    requirement.status !== "approved" ? (
                      <form
                        action={chooseElectiveAction}
                        className={styles.unchoose}
                      >
                        <Hidden plan={plan} />
                        <input
                          name="requirementId"
                          type="hidden"
                          value={requirement.id}
                        />
                        <input name="chosen" type="hidden" value="false" />
                        <button className={styles.linkButton} type="submit">
                          Fjern
                          <span className="nivaa-sr-only">
                            {" "}
                            {requirement.title}
                          </span>
                        </button>
                      </form>
                    ) : null
                  }
                  key={requirement.id}
                  logOpen={logOpen}
                  plan={plan}
                  requirement={requirement}
                />
              ))}
            </ul>
          </>
        )}
        {notChosen.length > 0 ? (
          <>
            {chosen.length > 0 ? (
              <h3 className={styles.subhead}>Kan velges</h3>
            ) : null}
            <ul className={styles.requirements}>
              {notChosen.map((requirement) => (
                <ElectiveRow
                  key={requirement.id}
                  logOpen={logOpen}
                  plan={plan}
                  requirement={requirement}
                />
              ))}
            </ul>
          </>
        ) : null}
      </section>

      <section
        aria-labelledby="okter-tittel"
        className={styles.sessions}
        id="okter"
      >
        <header className={styles.groupHead}>
          <h2 id="okter-tittel">Økter</h2>
          <span className={styles.groupCount}>{rows.length}</span>
        </header>
        {plan.entries.length === 0 ? (
          <p className={styles.empty}>Ingen økter ennå.</p>
        ) : (
          <div className={styles.tableWrap}>
            <table className={styles.table}>
              <thead>
                <tr>
                  <th scope="col">Dato</th>
                  <th scope="col">Målgruppe</th>
                  <th scope="col">Tema</th>
                  <th scope="col">Hører til</th>
                  <th className={styles.num} scope="col">
                    Tid
                  </th>
                </tr>
              </thead>
              <tbody>
                {rows.map(({ entry, planningMinutes }) => {
                  const belongs =
                    entry.requirementId &&
                    chosenOrMandatory.has(entry.requirementId)
                      ? requirementTitle.get(entry.requirementId)
                      : null;
                  const isSession = entry.category === "delivery";
                  const editable =
                    logOpen &&
                    !(
                      entry.requirementId &&
                      lockedRequirements.has(entry.requirementId)
                    );
                  return (
                    <Fragment key={entry.id}>
                      <tr
                        className={isSession ? styles.sessionRow : undefined}
                        id={`okt-${entry.id}`}
                      >
                        <td className={styles.nowrap}>
                          {shortDate.format(asDate(entry.occurredOn))}
                        </td>
                        <td>{entry.targetGroup}</td>
                        <td>
                          {entry.theme}
                          {entry.category === "planning" ? (
                            <span className={styles.tag}>Planlegging</span>
                          ) : null}
                        </td>
                        <td className={styles.muted}>
                          {belongs ?? "Annen praksis"}
                        </td>
                        <td className={`${styles.num} ${styles.nowrap}`}>
                          {formatMinutes(entry.minutes)}
                          {planningMinutes > 0 ? (
                            <small className={styles.planningAdd}>
                              + {formatMinutes(planningMinutes)} planlegging
                            </small>
                          ) : null}
                        </td>
                      </tr>
                      {isSession ? (
                        <tr className={styles.reflectionRow}>
                          <td colSpan={5}>
                            <SessionReflection
                              editable={editable}
                              entry={entry}
                              plan={plan}
                              planningMinutes={planningMinutes}
                            />
                          </td>
                        </tr>
                      ) : null}
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {withTeacher ? (
        <section
          aria-labelledby="send-tittel"
          className={styles.final}
          data-ready={summary.readyToSubmit ? "true" : "false"}
        >
          <div>
            <h2 id="send-tittel">
              {finished ? "Godkjent" : "Til godkjenning"}
            </h2>
            {finished ? null : <p>Loggen er låst så lenge.</p>}
          </div>
        </section>
      ) : attempt?.exhausted ? (
        <section className={styles.final} data-ready="false">
          <div>
            <h2>Ingen forsøk igjen</h2>
            <p>Du har brukt alle tre forsøkene på praksisen.</p>
          </div>
        </section>
      ) : (
        <SendWholePractice
          activityId={plan.activityId}
          courseRunId={plan.courseRunId}
          enrollmentId={plan.enrollmentId}
          missing={summary.missing}
          pending={
            signoffPending && supervisorStatus?.activeLink
              ? supervisorStatus.activeLink
              : null
          }
          ready={summary.readyToSubmit}
          route={wholePracticeRoute(supervisorStatus, plan.entries.length)}
          supervisor={plan.supervisor}
        />
      )}
    </main>
  );
}
