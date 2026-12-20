import { randomUUID } from "node:crypto";

import { Fragment, type ReactNode } from "react";

import {
  chooseElectiveAction,
  logPracticeSessionAction,
  submitPracticeAction,
  submitRequirementAction,
} from "@/app/student/practice/actions";

import {
  canSubmitRequirement,
  countedMinutes,
  deadlineState,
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

import { ReflectionFields, SessionReflection } from "./SessionReflection";
import { SupervisorPanel } from "./SupervisorPanel";
import type { SupervisorStatus } from "./supervisor-link";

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
  submitted: { text: "Hele praksisen er sendt til godkjenning.", ok: true },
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

function StatusPill({
  requirement,
}: Readonly<{ requirement: PracticeRequirement }>) {
  const state = requirementState(requirement);
  return (
    <span className={styles.pill} data-state={state}>
      {state === "approved" ? <span aria-hidden="true">✓ </span> : null}
      {requirementStateLabels[state]}
    </span>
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
  const percent = requirement.minMinutes
    ? Math.min(100, Math.round((counted / requirement.minMinutes) * 100))
    : 0;
  const editable = logOpen && state !== "approved" && state !== "submitted";
  const Heading = headingLevel === 4 ? "h4" : "h3";

  return (
    <li
      className={styles.requirement}
      data-state={state}
      id={`krav-${requirement.id}`}
    >
      <div className={styles.requirementHead}>
        <Heading>{requirement.title}</Heading>
        <StatusPill requirement={requirement} />
      </div>
      <p className={styles.requirementText}>{requirement.description}</p>

      {requirement.minMinutes ? (
        <div className={styles.minimum}>
          <div className={styles.minimumNumbers}>
            <strong>
              {formatHours(counted)} av {formatHours(requirement.minMinutes)} t
            </strong>
            <span>
              Planlegging og evaluering teller inntil{" "}
              {formatMinutes(planningCap)}:{" "}
              {formatMinutes(
                Math.min(requirement.planningMinutes, planningCap),
              )}{" "}
              brukt
            </span>
          </div>
          <div
            aria-label={`${formatHours(counted)} av ${formatHours(requirement.minMinutes)} timer`}
            aria-valuemax={100}
            aria-valuemin={0}
            aria-valuenow={percent}
            className={styles.bar}
            role="progressbar"
          >
            <span style={{ width: `${percent}%` }} />
          </div>
        </div>
      ) : (
        <p className={styles.logged}>
          {requirement.entryCount === 0
            ? "Ingen økter ført ennå."
            : `${requirement.entryCount} ${requirement.entryCount === 1 ? "økt" : "økter"} · ${formatMinutes(logged)}`}
        </p>
      )}

      {state === "revision_required" && requirement.statusNote ? (
        <p className={styles.feedback} role="note">
          <strong>Tilbakemelding:</strong> {requirement.statusNote}
        </p>
      ) : null}
      {state === "submitted" ? (
        <p className={styles.waiting}>
          Ligger hos kurslæreren. Du får beskjed når kravet er vurdert.
        </p>
      ) : null}

      {editable ? (
        <div className={styles.requirementActions}>
          <a
            className="nivaa-button nivaa-button--quiet"
            href={`?${new URLSearchParams({ kurs: plan.courseRunId, krav: requirement.id }).toString()}#ny-okt`}
          >
            Før økt på dette kravet
          </a>
          {canSubmitRequirement(requirement) ? (
            <details className={styles.submitRequirement}>
              <summary className="nivaa-button nivaa-button--secondary">
                Send til godkjenning
              </summary>
              <form action={submitRequirementAction}>
                <Hidden plan={plan} />
                <input
                  name="requirementId"
                  type="hidden"
                  value={requirement.id}
                />
                <label>
                  <span>Kommentar til kurslæreren (valgfritt)</span>
                  <textarea
                    defaultValue={requirement.submittedNote ?? ""}
                    maxLength={4000}
                    name="note"
                    placeholder="For eksempel hva du lærte, eller hvor skjemaet ligger."
                    rows={3}
                  />
                </label>
                <button
                  className="nivaa-button nivaa-button--primary"
                  type="submit"
                >
                  Send {requirement.title.toLocaleLowerCase("nb-NO")} til
                  godkjenning
                </button>
              </form>
            </details>
          ) : requirement.minMinutes && requirement.entryCount > 0 ? (
            <span className={styles.hint}>
              Kan sendes inn ved {formatHours(requirement.minMinutes)} t
            </span>
          ) : null}
        </div>
      ) : null}
      {footer}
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
    <li className={styles.electiveOption} id={`krav-${requirement.id}`}>
      <div>
        <h4>{requirement.title}</h4>
        <p>{requirement.description}</p>
      </div>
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
  courseTitle,
  plan,
  notice,
  preselectRequirementId,
  supervisorStatus = null,
  today,
}: Readonly<{
  courseTitle: string;
  plan: PracticePlan;
  notice?: string;
  preselectRequirementId?: string;
  /** Null når veilederbekreftelse ikke er tilgjengelig (migrasjonen mangler). */
  supervisorStatus?: SupervisorStatus | null;
  today: string;
}>) {
  const summary = summarizePlan(plan);
  const deadline = deadlineState(plan, today);
  const mandatory = mandatoryRequirements(plan);
  const electives = electiveRequirements(plan);
  const chosen = electives.filter((requirement) => requirement.chosen);
  const notChosen = electives.filter((requirement) => !requirement.chosen);
  const logOpen =
    plan.submissionStatus === null ||
    plan.submissionStatus === "revision_required";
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

  const minimum = summary.minimum;
  const totalPercent = Math.min(
    100,
    (summary.totalMinutes / plan.requiredMinutes) * 100,
  );
  const minimumShare = Math.min(
    totalPercent,
    (summary.minimumCounted / plan.requiredMinutes) * 100,
  );
  const markerPercent = minimum?.minMinutes
    ? Math.min(100, (minimum.minMinutes / plan.requiredMinutes) * 100)
    : null;

  return (
    <main className={styles.page} id="main-content" tabIndex={-1}>
      <header className={styles.header}>
        <div>
          <p className={styles.eyebrow}>{courseTitle}</p>
          <h1>Praksis i klubb</h1>
          <p className={styles.lead}>
            Før hver økt du holder i klubben. Alle timer teller mot totalen.
          </p>
        </div>
        {/* Sivert 19.12: hovedhandlingen skal synes uten å scrolle. */}
        {logOpen ? (
          <a
            className={`nivaa-button nivaa-button--primary ${styles.headerCta}`}
            href="#ny-okt"
          >
            + Før en økt
          </a>
        ) : null}
      </header>

      {noticeCopy ? (
        <p
          className={styles.notice}
          data-ok={noticeCopy.ok ? "true" : "false"}
          role={noticeCopy.ok ? "status" : "alert"}
        >
          {noticeCopy.text}
        </p>
      ) : null}

      <section aria-labelledby="teller" className={styles.overview}>
        <div className={styles.counter}>
          <h2 className={styles.counterValue} id="teller">
            {formatHours(summary.totalMinutes)}
            <span> av {formatHours(plan.requiredMinutes)} timer</span>
          </h2>
          <p className={styles.counterRest}>
            {summary.remainingMinutes > 0
              ? `${formatHours(summary.remainingMinutes)} t igjen til totalen`
              : "Totalen er nådd"}
          </p>
          <div
            aria-label={`${formatHours(summary.totalMinutes)} av ${formatHours(plan.requiredMinutes)} timer ført`}
            className={styles.stack}
            role="img"
          >
            <span
              className={styles.stackMinimum}
              style={{ width: `${minimumShare}%` }}
            />
            <span
              className={styles.stackOther}
              style={{ width: `${Math.max(0, totalPercent - minimumShare)}%` }}
            />
            {markerPercent !== null ? (
              <span
                className={styles.marker}
                style={{ left: `${markerPercent}%` }}
              />
            ) : null}
          </div>
          <ul className={styles.legend}>
            {minimum ? (
              <li>
                <span className={styles.swatchMinimum} aria-hidden="true" />
                {minimum.title}: {formatHours(summary.minimumCounted)} av{" "}
                {formatHours(minimum.minMinutes ?? 0)} t
              </li>
            ) : null}
            <li>
              <span className={styles.swatchOther} aria-hidden="true" />
              Andre krav og annen praksis:{" "}
              {formatHours(
                Math.max(0, summary.totalMinutes - summary.minimumCounted),
              )}{" "}
              t
            </li>
            {minimum ? (
              <li>
                <span className={styles.swatchMarker} aria-hidden="true" />
                Streken viser minimumet for{" "}
                {minimum.title.toLocaleLowerCase("nb-NO")}
              </li>
            ) : null}
          </ul>
        </div>

        <dl className={styles.facts}>
          {deadline ? (
            <div data-state={deadline.state}>
              <dt>
                {deadline.state === "open" ? "Frist" : "Fristen er passert"}
              </dt>
              <dd>
                {deadline.state === "open" ? (
                  <>
                    <strong>{longDate.format(asDate(deadline.date))}</strong>
                    <span>
                      {deadline.daysLeft} dager igjen. Etter fristen er neste
                      mulighet for godkjenning{" "}
                      {plan.nextReviewOn
                        ? longDate.format(asDate(plan.nextReviewOn))
                        : "senere"}
                      .
                    </span>
                  </>
                ) : (
                  <>
                    <strong>
                      Neste godkjenning {longDate.format(asDate(deadline.date))}
                    </strong>
                    <span>
                      Praksisen ble ikke godkjent innen{" "}
                      {longDate.format(
                        asDate(plan.deadlineOn ?? deadline.date),
                      )}
                      . Fortsett å føre, og send inn før neste godkjenning.
                    </span>
                  </>
                )}
              </dd>
            </div>
          ) : null}
          <div>
            <dt>Veileder i klubben</dt>
            <dd>
              {supervisorStatus ? (
                <SupervisorPanel
                  activityId={plan.activityId}
                  enrollmentId={plan.enrollmentId}
                  entryCount={plan.entries.length}
                  status={supervisorStatus}
                  supervisor={plan.supervisor}
                  who="student"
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
                <span>
                  Ikke registrert. Klubben oppgir veileder ved påmelding.
                </span>
              )}
            </dd>
          </div>
        </dl>
      </section>

      {logOpen ? (
        <section
          aria-labelledby="ny-okt-tittel"
          className={styles.form}
          id="ny-okt"
        >
          <h2 id="ny-okt-tittel">Før en økt</h2>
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
                    {requirement.kind === "mandatory"
                      ? "Obligatorisk: "
                      : "Valgt: "}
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
                  Velg målgruppe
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
                <option value="delivery">Ledet eller deltok på økt</option>
                <option value="planning">
                  Planlegging uten økt (f.eks. periodeplan)
                </option>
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
                placeholder="For eksempel: Putting, avstandskontroll med lek"
                required
                type="text"
              />
            </label>
            <details className={styles.formReflection}>
              <summary>Legg til planlegging og evaluering (valgfritt)</summary>
              <p className={styles.hint}>
                Gjelder økter du leder. Evalueringen kan du også skrive senere,
                på økta i lista.
              </p>
              <ReflectionFields />
            </details>
            <div className={styles.formActions}>
              <button
                className="nivaa-button nivaa-button--primary"
                type="submit"
              >
                Legg til økt
              </button>
            </div>
          </form>
        </section>
      ) : null}

      <section
        aria-labelledby="obligatorisk"
        className={styles.group}
        data-kind="mandatory"
      >
        <header className={styles.groupHead}>
          <div>
            <h2 id="obligatorisk">
              <span aria-hidden="true" className={styles.lock}>
                <svg
                  viewBox="0 0 16 16"
                  width="14"
                  height="14"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                >
                  <rect x="3" y="7" width="10" height="7" rx="1.5" />
                  <path d="M5.5 7V5a2.5 2.5 0 0 1 5 0v2" />
                </svg>
              </span>
              Obligatorisk
            </h2>
            <p>Må gjennomføres og godkjennes. Kan ikke velges bort.</p>
          </div>
          <span className={styles.groupCount}>
            {summary.mandatoryApproved} av {summary.mandatoryCount} godkjent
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
          <div>
            <h2 id="valgfrie-tittel">
              Velg minst {plan.electivesRequired} av {electives.length}
            </h2>
            <p>
              Du velger selv hvilke krav du gjør. Du kan bytte så lenge kravet
              ikke er sendt til godkjenning.
            </p>
          </div>
          <span className={styles.groupCount}>
            <span aria-hidden="true" className={styles.dots}>
              {Array.from({ length: plan.electivesRequired }, (_, index) => (
                <span
                  data-filled={
                    index < summary.electivesApproved
                      ? "true"
                      : index < chosen.length
                        ? "half"
                        : "false"
                  }
                  key={index}
                />
              ))}
            </span>
            {summary.electivesApproved} av {plan.electivesRequired} godkjent
          </span>
        </header>
        <h3 className={styles.subhead}>Dine valg ({chosen.length})</h3>
        {chosen.length === 0 ? (
          <p className={styles.empty}>
            Du har ikke valgt noen krav ennå. Velg minst{" "}
            {plan.electivesRequired} fra listen under.
          </p>
        ) : (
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
                        Bytt ut: fjern{" "}
                        {requirement.title.toLocaleLowerCase("nb-NO")} fra
                        valgene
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
        )}
        {notChosen.length > 0 ? (
          <>
            <h3 className={styles.subhead}>Andre krav du kan velge</h3>
            <ul className={styles.electiveList}>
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
          <span className={styles.groupCount}>
            {rows.length} {rows.length === 1 ? "økt" : "økter"} ·{" "}
            {formatHours(summary.totalMinutes)} t
          </span>
        </header>
        {plan.entries.length === 0 ? (
          <p className={styles.empty}>Ingen økter ført ennå.</p>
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
                        <td>{entry.targetGroup ?? "Ikke oppgitt"}</td>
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

      <section
        aria-labelledby="send-tittel"
        className={styles.final}
        data-ready={summary.readyToSubmit ? "true" : "false"}
      >
        <div>
          <h2 id="send-tittel">
            {finished
              ? "Praksisen er godkjent"
              : plan.submissionStatus === "submitted"
                ? "Hele praksisen ligger til godkjenning"
                : "Send hele praksisen"}
          </h2>
          {finished ? (
            <p>
              Alle krav er godkjent, og praksisen er huket av i læringsløpet.
            </p>
          ) : plan.submissionStatus === "submitted" ? (
            <p>Loggen er låst mens kurslæreren går gjennom den.</p>
          ) : summary.readyToSubmit ? (
            <p>
              Alle krav er godkjent og totalen er nådd. Send loggen til endelig
              godkjenning.
            </p>
          ) : (
            <p>
              Kan sendes når dette er på plass: {summary.missing.join(", ")}.
            </p>
          )}
        </div>
        {logOpen ? (
          <form action={submitPracticeAction}>
            <Hidden plan={plan} />
            <button
              className="nivaa-button nivaa-button--primary"
              disabled={!summary.readyToSubmit}
              type="submit"
            >
              Send hele praksisen
            </button>
          </form>
        ) : null}
      </section>
    </main>
  );
}
