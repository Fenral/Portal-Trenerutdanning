import Link from "next/link";
import { notFound } from "next/navigation";

import { loadPracticePlanForStaff } from "@/features/practice/plan-data";
import {
  countedMinutes,
  formatHours,
  formatMinutes,
  requirementState,
  requirementStateLabels,
  summarizePlan,
  type PracticePlan,
  type PracticeRequirement,
} from "@/features/practice/plan-model";
import styles from "@/features/practice/PracticePlan.module.css";
import { pageTitle } from "@/lib/brand";
import { createSupabaseServerClient } from "@/lib/supabase/server";

import { reviewRequirementAction } from "./actions";

export const metadata = {
  title: pageTitle("Arbeidskrav i praksis"),
};

export const dynamic = "force-dynamic";

type PageProps = Readonly<{
  params: Promise<{ enrollmentId: string; activityId: string }>;
  searchParams: Promise<{ notice?: string }>;
}>;

const shortDate = new Intl.DateTimeFormat("nb-NO", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "Europe/Oslo",
});

const notices: Readonly<Record<string, { text: string; ok: boolean }>> = {
  approved: {
    text: "Kravet er godkjent. Deltakeren har fått haken.",
    ok: true,
  },
  returned: {
    text: "Kravet er sendt tilbake med tilbakemeldingen din.",
    ok: true,
  },
  comment: {
    text: "Skriv en tilbakemelding når du sender et krav tilbake.",
    ok: false,
  },
  error: { text: "Vedtaket ble ikke lagret. Prøv igjen.", ok: false },
};

function RequirementReview({
  plan,
  requirement,
}: Readonly<{ plan: PracticePlan; requirement: PracticeRequirement }>) {
  const state = requirementState(requirement);
  const entries = plan.entries.filter(
    (entry) => entry.requirementId === requirement.id,
  );

  return (
    <li
      className={styles.requirement}
      data-state={state}
      id={`krav-${requirement.id}`}
    >
      <div className={styles.requirementHead}>
        <h4>
          {requirement.title}
          <span className={styles.tag}>
            {requirement.kind === "mandatory" ? "Obligatorisk" : "Valgfritt"}
          </span>
        </h4>
        <span className={styles.pill} data-state={state}>
          {requirementStateLabels[state]}
        </span>
      </div>
      <p className={styles.requirementText}>{requirement.description}</p>
      <p className={styles.logged}>
        {requirement.minMinutes
          ? `${formatHours(countedMinutes(requirement))} av ${formatHours(requirement.minMinutes)} t som teller (planlegging inntil ${requirement.maxPlanningPercent} %)`
          : `${entries.length} ${entries.length === 1 ? "økt" : "økter"} · ${formatMinutes(requirement.deliveryMinutes + requirement.planningMinutes)}`}
      </p>
      {entries.length > 0 ? (
        <ul className={styles.electiveList}>
          {entries.map((entry) => (
            <li className={styles.electiveOption} key={entry.id}>
              <div>
                <h4>{entry.theme}</h4>
                <p>
                  {shortDate.format(new Date(`${entry.occurredOn}T12:00:00Z`))}{" "}
                  · {entry.targetGroup ?? "Målgruppe ikke oppgitt"}
                  {entry.category === "planning" ? " · Planlegging" : ""}
                </p>
              </div>
              <strong>{formatMinutes(entry.minutes)}</strong>
            </li>
          ))}
        </ul>
      ) : null}
      {requirement.submittedNote ? (
        <p
          className={styles.feedback}
          style={{ background: "var(--nivaa-info-soft)" }}
        >
          <strong>Fra deltakeren:</strong> {requirement.submittedNote}
        </p>
      ) : null}
      {state === "revision_required" && requirement.statusNote ? (
        <p className={styles.feedback}>
          <strong>Din tilbakemelding:</strong> {requirement.statusNote}
        </p>
      ) : null}
      {state === "submitted" ? (
        <form action={reviewRequirementAction} className={styles.sessionForm}>
          <input name="enrollmentId" type="hidden" value={plan.enrollmentId} />
          <input name="activityId" type="hidden" value={plan.activityId} />
          <input name="requirementId" type="hidden" value={requirement.id} />
          <label className={styles.wide}>
            <span>Tilbakemelding (må fylles ut hvis du sender tilbake)</span>
            <input maxLength={4000} name="comment" type="text" />
          </label>
          <div
            className={styles.formActions}
            style={{ gap: "0.5rem", flexWrap: "wrap" }}
          >
            <button
              className="nivaa-button nivaa-button--primary"
              name="intent"
              type="submit"
              value="approve"
            >
              Godkjenn
            </button>
            <button
              className="nivaa-button nivaa-button--secondary"
              name="intent"
              type="submit"
              value="request_revision"
            >
              Send tilbake
            </button>
          </div>
        </form>
      ) : null}
    </li>
  );
}

export default async function TeacherPracticeRequirementsPage({
  params,
  searchParams,
}: PageProps) {
  const [{ enrollmentId, activityId }, query, client] = await Promise.all([
    params,
    searchParams,
    createSupabaseServerClient(),
  ]);

  let plan: PracticePlan;
  try {
    plan = await loadPracticePlanForStaff(client, enrollmentId, activityId);
  } catch {
    notFound();
  }

  const summary = summarizePlan(plan);
  const notice = query.notice ? notices[query.notice] : undefined;
  const mandatory = plan.requirements.filter((r) => r.kind === "mandatory");
  const chosen = plan.requirements.filter(
    (r) => r.kind === "elective" && r.chosen,
  );

  return (
    <main className={styles.page} id="main-content" tabIndex={-1}>
      <Link href="/teacher/practice">← Praksis til oppfølging</Link>
      <header className={styles.header}>
        <p className={styles.eyebrow}>{plan.activityTitle}</p>
        <h1>{plan.studentName ?? "Deltaker"}</h1>
        <p className={styles.lead}>
          {formatHours(summary.totalMinutes)} av{" "}
          {formatHours(plan.requiredMinutes)} timer ført ·{" "}
          {summary.mandatoryApproved} av {summary.mandatoryCount} obligatoriske
          godkjent · {summary.electivesApproved} av {plan.electivesRequired}{" "}
          valgfrie godkjent
          {plan.supervisor ? ` · Veileder: ${plan.supervisor.fullName}` : ""}
        </p>
      </header>

      {notice ? (
        <p
          className={styles.notice}
          data-ok={notice.ok ? "true" : "false"}
          role={notice.ok ? "status" : "alert"}
        >
          {notice.text}
        </p>
      ) : null}

      <section
        aria-labelledby="obl"
        className={styles.group}
        data-kind="mandatory"
      >
        <header className={styles.groupHead}>
          <h2 id="obl">Obligatorisk</h2>
        </header>
        <ul className={styles.requirements}>
          {mandatory.map((requirement) => (
            <RequirementReview
              key={requirement.id}
              plan={plan}
              requirement={requirement}
            />
          ))}
        </ul>
      </section>

      <section
        aria-labelledby="valgt"
        className={styles.group}
        data-kind="elective"
      >
        <header className={styles.groupHead}>
          <h2 id="valgt">
            Valgte krav ({chosen.length} valgt, minst {plan.electivesRequired})
          </h2>
        </header>
        {chosen.length === 0 ? (
          <p className={styles.empty}>
            Deltakeren har ikke valgt noen krav ennå.
          </p>
        ) : (
          <ul className={styles.requirements}>
            {chosen.map((requirement) => (
              <RequirementReview
                key={requirement.id}
                plan={plan}
                requirement={requirement}
              />
            ))}
          </ul>
        )}
      </section>
    </main>
  );
}
