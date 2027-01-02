import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * Tre forsøk på alt med frist (Sivert 27.12.2026): eksamen og praksis.
 * En levering som ikke blir godkjent, og en frist uten levering, bruker opp
 * ett forsøk hver. Regelen ligger i databasen (`private.attempt_state`);
 * her leses bare svaret, så alle sidene viser samme frist.
 */
export const ATTEMPT_COUNT = 3;

export type ActivityAttempt = Readonly<{
  enrollmentId: string;
  activityId: string;
  kind: "assignment" | "practice";
  /** Forsøket som er i gang, eller det siste når alle er brukt. */
  attempt: number;
  /** Fristen for det forsøket. */
  deadline: string;
  /** Fristene for alle forsøkene, i rekkefølge. */
  deadlines: readonly string[];
  /** Levert, og ikke sendt tilbake. */
  pending: boolean;
  /** Ingen forsøk igjen. */
  exhausted: boolean;
  /** Det tredje forsøket er levert og ikke godkjent. */
  failed?: boolean;
  /** Administrator har gitt forsøket tilbake: gyldig fravær eller ekstra. */
  reopened?: AttemptReopening | null;
}>;

export type AttemptReopening = "absence" | "extra";

type AttemptRow = Readonly<{
  enrollment_id: string;
  activity_id: string;
  kind: "assignment" | "practice";
  attempt: number;
  deadline: string;
  deadlines: readonly string[];
  pending: boolean;
  exhausted: boolean;
  reopened: AttemptReopening | null;
  /** Mangler til migrasjonen 20270102150000 er kjørt. */
  failed?: boolean;
}>;

export type EnrollmentAttempts = Readonly<{
  all: readonly ActivityAttempt[];
  find: (enrollmentId: string, activityId: string) => ActivityAttempt | null;
}>;

export async function loadEnrollmentAttempts(
  client: SupabaseClient,
  enrollmentIds: readonly string[],
): Promise<EnrollmentAttempts> {
  if (enrollmentIds.length === 0) return { all: [], find: () => null };

  const { data, error } = await client.rpc("list_enrollment_attempts", {
    target_enrollment_ids: [...enrollmentIds],
  });
  if (error) throw new Error(`ATTEMPTS_LOAD_FAILED:${error.message}`);

  // En rad uten frist har ingenting å vise. Det gjelder bare praksis på et
  // kurs uten sluttdato.
  const all = ((data ?? []) as AttemptRow[])
    .filter((row) => row.deadline !== null)
    .map((row) => ({
      enrollmentId: row.enrollment_id,
      activityId: row.activity_id,
      kind: row.kind,
      attempt: row.attempt,
      deadline: row.deadline,
      deadlines: row.deadlines,
      pending: row.pending,
      exhausted: row.exhausted,
      reopened: row.reopened,
      failed: row.failed ?? false,
    }));
  const byKey = new Map(
    all.map((row) => [`${row.enrollmentId}:${row.activityId}`, row]),
  );
  return {
    all,
    find: (enrollmentId, activityId) =>
      byKey.get(`${enrollmentId}:${activityId}`) ?? null,
  };
}

/**
 * Siste frist som gikk ut uten godkjent levering. Deltakeren har fått en ny
 * frist, men kurslæreren skal fortsatt se at den forrige ble brukt opp.
 */
export function missedDeadline(
  attempt: ActivityAttempt | null,
  now: Date,
): string | null {
  if (!attempt || attempt.pending) return null;
  return (
    attempt.deadlines
      .filter((deadline) => new Date(deadline).getTime() < now.getTime())
      .at(-1) ?? null
  );
}

/** «Forsøk 2 av 3», eller at det er stopp. */
export function attemptLabel(
  attempt: Pick<
    ActivityAttempt,
    "attempt" | "exhausted" | "failed" | "reopened"
  >,
): string {
  if (attempt.reopened === "extra") return "Ekstra forsøk";
  if (attempt.failed) return "Strøket på tredje forsøk";
  return attempt.exhausted
    ? "Ingen forsøk igjen"
    : `Forsøk ${attempt.attempt} av ${ATTEMPT_COUNT}`;
}

/**
 * Gir et brukt forsøk tilbake med ny frist (Sivert 29.12.2026): gyldig fravær,
 * eller et ekstra når alle tre er brukt. Bare administrator. Årsaken spørres
 * det ikke etter, for den kan være en helseopplysning.
 */
export async function reopenAttempt(
  client: SupabaseClient,
  input: Readonly<{
    enrollmentId: string;
    activityId: string;
    deadline: string;
    kind: AttemptReopening;
  }>,
): Promise<void> {
  const { error } = await client.rpc("reopen_attempt", {
    target_enrollment_id: input.enrollmentId,
    target_activity_id: input.activityId,
    target_deadline: input.deadline,
    target_kind: input.kind,
  });
  if (error) throw new Error(`ATTEMPT_REOPEN_FAILED:${error.message}`);
}
