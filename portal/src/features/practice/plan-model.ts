/**
 * Praksis i klubb: kravene, valgene og timetellingen, uten databasekall.
 *
 * Modellen (besluttet av Sivert 2026-12-16):
 *  - Alle timer som føres teller mot totalen (45 t for Trener 1, 75 t for T2).
 *  - Bare praksiskravet har et timeminimum. Inntil maxPlanningPercent av
 *    minimumet kan være planlegging og evaluering.
 *  - Obligatoriske krav må godkjennes. Av de valgfrie velger deltakeren selv,
 *    og minst electivesRequired må godkjennes.
 */

export type PracticeRequirementStatus =
  "submitted" | "approved" | "revision_required";

export type PracticeRequirement = Readonly<{
  id: string;
  kind: "mandatory" | "elective";
  title: string;
  description: string;
  minMinutes: number | null;
  maxPlanningPercent: number;
  chosen: boolean;
  status: PracticeRequirementStatus | null;
  statusNote: string | null;
  statusAt: string | null;
  submittedNote: string | null;
  deliveryMinutes: number;
  planningMinutes: number;
  entryCount: number;
}>;

export type PracticePlanEntry = Readonly<{
  id: string;
  occurredOn: string;
  minutes: number;
  category: "delivery" | "planning";
  theme: string;
  targetGroup: string | null;
  requirementId: string | null;
  createdAt: string;
  /** Planleggingsrad som hører til en økt: id-en til økta. */
  sessionEntryId?: string | null;
  /** Deltakerens plan for økta (mål og opplegg). */
  plan?: string | null;
  /** Deltakerens evaluering etter økta. */
  evaluation?: string | null;
}>;

export type PracticePlan = Readonly<{
  activityId: string;
  activityTitle: string;
  enrollmentId: string;
  courseRunId: string;
  studentName: string | null;
  requiredMinutes: number;
  electivesRequired: number;
  deadlineOn: string | null;
  nextReviewOn: string | null;
  targetGroups: readonly string[];
  submissionStatus:
    | "submitted"
    | "approved_manual"
    | "approved_auto"
    | "revision_required"
    | null;
  supervisor: Readonly<{
    fullName: string;
    roleTitle: string | null;
    clubName: string | null;
    email: string | null;
  }> | null;
  requirements: readonly PracticeRequirement[];
  entries: readonly PracticePlanEntry[];
}>;

/** Hvor mange minutter som teller mot kravets timeminimum. */
export function countedMinutes(requirement: PracticeRequirement): number {
  if (requirement.minMinutes === null) {
    return requirement.deliveryMinutes + requirement.planningMinutes;
  }
  const planningCap = Math.floor(
    (requirement.minMinutes * requirement.maxPlanningPercent) / 100,
  );
  return (
    requirement.deliveryMinutes +
    Math.min(requirement.planningMinutes, planningCap)
  );
}

export function totalMinutes(plan: PracticePlan): number {
  return plan.entries.reduce((sum, entry) => sum + entry.minutes, 0);
}

export function mandatoryRequirements(
  plan: PracticePlan,
): readonly PracticeRequirement[] {
  return plan.requirements.filter(
    (requirement) => requirement.kind === "mandatory",
  );
}

export function electiveRequirements(
  plan: PracticePlan,
): readonly PracticeRequirement[] {
  return plan.requirements.filter(
    (requirement) => requirement.kind === "elective",
  );
}

export function chosenElectives(
  plan: PracticePlan,
): readonly PracticeRequirement[] {
  return electiveRequirements(plan).filter((requirement) => requirement.chosen);
}

/** Krav som kan føres økter på: obligatoriske og valgte valgfrie. */
export function loggableRequirements(
  plan: PracticePlan,
): readonly PracticeRequirement[] {
  return plan.requirements.filter(
    (requirement) =>
      requirement.chosen &&
      requirement.status !== "submitted" &&
      requirement.status !== "approved",
  );
}

/** Tallet minuttene for praksiskravet (det ene med timeminimum). */
export function minimumRequirement(
  plan: PracticePlan,
): PracticeRequirement | null {
  return (
    plan.requirements.find((requirement) => requirement.minMinutes !== null) ??
    null
  );
}

export type RequirementState =
  | "approved"
  | "submitted"
  | "revision_required"
  | "in_progress"
  | "not_started"
  | "not_chosen";

export function requirementState(
  requirement: PracticeRequirement,
): RequirementState {
  if (requirement.status === "approved") return "approved";
  if (requirement.status === "submitted") return "submitted";
  if (requirement.status === "revision_required") return "revision_required";
  if (!requirement.chosen) return "not_chosen";
  return requirement.entryCount > 0 ? "in_progress" : "not_started";
}

export const requirementStateLabels: Readonly<
  Record<RequirementState, string>
> = {
  approved: "Godkjent",
  submitted: "Til godkjenning",
  revision_required: "Må utbedres",
  in_progress: "Påbegynt",
  not_started: "Ikke startet",
  not_chosen: "Ikke valgt",
};

/** Kan deltakeren sende kravet til godkjenning nå? */
export function canSubmitRequirement(
  requirement: PracticeRequirement,
): boolean {
  if (!requirement.chosen) return false;
  if (requirement.status === "submitted" || requirement.status === "approved") {
    return false;
  }
  if (requirement.entryCount === 0) return false;
  if (requirement.minMinutes !== null) {
    return countedMinutes(requirement) >= requirement.minMinutes;
  }
  return true;
}

export type PlanSummary = Readonly<{
  totalMinutes: number;
  requiredMinutes: number;
  remainingMinutes: number;
  minimum: PracticeRequirement | null;
  minimumCounted: number;
  mandatoryApproved: number;
  mandatoryCount: number;
  electivesApproved: number;
  electivesChosen: number;
  electivesRequired: number;
  /** Det som mangler før hele praksisen kan sendes inn, i klartekst. */
  missing: readonly string[];
  readyToSubmit: boolean;
}>;

export function formatMinutes(minutes: number): string {
  const hours = Math.floor(minutes / 60);
  const remainder = minutes % 60;
  if (hours === 0) return `${remainder} min`;
  return remainder === 0 ? `${hours} t` : `${hours} t ${remainder} min`;
}

/** Timer med én desimal og komma, som «31,5». */
export function formatHours(minutes: number): string {
  const hours = Math.round((minutes / 60) * 10) / 10;
  return Number.isInteger(hours)
    ? String(hours)
    : hours.toFixed(1).replace(".", ",");
}

export function summarizePlan(plan: PracticePlan): PlanSummary {
  const total = totalMinutes(plan);
  const minimum = minimumRequirement(plan);
  const mandatory = mandatoryRequirements(plan);
  const electives = electiveRequirements(plan);
  const mandatoryApproved = mandatory.filter(
    (requirement) => requirement.status === "approved",
  ).length;
  const electivesApproved = electives.filter(
    (requirement) => requirement.chosen && requirement.status === "approved",
  ).length;
  const electivesChosen = electives.filter(
    (requirement) => requirement.chosen,
  ).length;

  const missing: string[] = [];
  if (total < plan.requiredMinutes) {
    missing.push(`${formatHours(plan.requiredMinutes - total)} t til totalen`);
  }
  for (const requirement of mandatory) {
    if (requirement.status !== "approved") {
      missing.push(`${requirement.title} godkjent`);
    }
  }
  const electivesMissing = Math.max(
    0,
    plan.electivesRequired - electivesApproved,
  );
  if (electivesMissing > 0) {
    missing.push(
      electivesMissing === 1
        ? "1 valgfritt krav godkjent"
        : `${electivesMissing} valgfrie krav godkjent`,
    );
  }

  return {
    totalMinutes: total,
    requiredMinutes: plan.requiredMinutes,
    remainingMinutes: Math.max(0, plan.requiredMinutes - total),
    minimum,
    minimumCounted: minimum ? countedMinutes(minimum) : 0,
    mandatoryApproved,
    mandatoryCount: mandatory.length,
    electivesApproved,
    electivesChosen,
    electivesRequired: plan.electivesRequired,
    missing,
    readyToSubmit: missing.length === 0,
  };
}

export type DeadlineState = Readonly<{
  state: "open" | "passed";
  /** Dato som gjelder nå: fristen, eller neste mulighet når fristen er passert. */
  date: string;
  daysLeft: number | null;
}>;

/** Fristen 1. november, med 1. februar som neste mulighet. */
export function deadlineState(
  plan: Pick<PracticePlan, "deadlineOn" | "nextReviewOn">,
  today: string,
): DeadlineState | null {
  if (!plan.deadlineOn) return null;
  const day = 24 * 60 * 60 * 1000;
  const toTime = (value: string) => Date.parse(`${value}T12:00:00Z`);
  if (toTime(today) <= toTime(plan.deadlineOn)) {
    return {
      state: "open",
      date: plan.deadlineOn,
      daysLeft: Math.round((toTime(plan.deadlineOn) - toTime(today)) / day),
    };
  }
  return {
    state: "passed",
    date: plan.nextReviewOn ?? plan.deadlineOn,
    daysLeft: plan.nextReviewOn
      ? Math.round((toTime(plan.nextReviewOn) - toTime(today)) / day)
      : null,
  };
}

/**
 * Økter med planlegging og evaluering samlet på økta.
 *
 * Sivert 2026-12-20: planlegging og evaluering skal ligge på økta. Tiden føres
 * fortsatt som egne planleggingsrader (de teller som før), men radene som er
 * knyttet til en økt vises sammen med den, ikke som egne linjer.
 */
export type PracticeSessionRow = Readonly<{
  entry: PracticePlanEntry;
  planningMinutes: number;
}>;

export function sessionRows(
  entries: readonly PracticePlanEntry[],
): PracticeSessionRow[] {
  const sessionIds = new Set(
    entries.filter((entry) => entry.category === "delivery").map((e) => e.id),
  );
  const planningBySession = new Map<string, number>();
  for (const entry of entries) {
    if (entry.sessionEntryId && sessionIds.has(entry.sessionEntryId)) {
      planningBySession.set(
        entry.sessionEntryId,
        (planningBySession.get(entry.sessionEntryId) ?? 0) + entry.minutes,
      );
    }
  }
  return entries
    .filter(
      (entry) =>
        !(entry.sessionEntryId && sessionIds.has(entry.sessionEntryId)),
    )
    .map((entry) => ({
      entry,
      planningMinutes: planningBySession.get(entry.id) ?? 0,
    }));
}
