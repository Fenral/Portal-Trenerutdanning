/** Tilstanden på studentens siste innsending for en aktivitet. */
export type StudentSubmissionState =
  "submitted" | "revision_required" | "graded" | "approved";

/**
 * De to innsendingstabellene har ikke samme statusnavn:
 * `assignment_submission_status` har «approved», mens
 * `practice_submission_status` har «approved_manual» og «approved_auto».
 * For studenten er alle tre samme vedtak.
 */
const SUBMISSION_STATES: ReadonlyMap<string, StudentSubmissionState> = new Map([
  ["submitted", "submitted"],
  ["revision_required", "revision_required"],
  ["graded", "graded"],
  ["approved", "approved"],
  ["approved_manual", "approved"],
  ["approved_auto", "approved"],
]);

/**
 * Én liste over hvilke statuser som bærer et vedtak. Uten den måtte hver flate
 * gjenta den samme whitelisten, og en ny status ville blitt stille droppet ett
 * sted og båret videre et annet.
 */
export function asStudentSubmissionState(
  status: string | null | undefined,
): StudentSubmissionState | null {
  return (status ? SUBMISSION_STATES.get(status) : null) ?? null;
}

/** Hvordan et vedtak leses av flatene som viser arbeidskravet. */
export type SubmissionOutcome =
  "done" | "pending_review" | "revision_required" | "failed";

/**
 * Rangstigen for hvordan siste vedtak skal leses — ett sted, for alle
 * studentflatene. Rekkefølgen er bevisst: fullført vinner over alt, arbeid som
 * ligger hos læreren skal aldri fremstå som forfalt, og «graded» uten
 * fullføring er en F (ikke en manglende innlevering).
 *
 * `null` betyr «ingen vedtak ennå» — da avgjør kalleren selv om kravet er
 * forfalt eller kommer, siden bare den kjenner fristen.
 */
export function submissionOutcome(
  completed: boolean,
  state: string | null | undefined,
): SubmissionOutcome | null {
  if (completed || state === "approved") return "done";
  if (state === "submitted") return "pending_review";
  if (state === "revision_required") return "revision_required";
  if (state === "graded") return "failed";
  return null;
}

export type SubmissionStateRow = Readonly<{
  activityId: string;
  status: string;
  /** Versjonsnummer; høyeste vinner. */
  version: number;
}>;

/**
 * Bare den nyeste versjonen sier noe om hvor ballen ligger nå. Uten
 * versjonssortering kan en eldre «må utbedres» overskrive en nyere
 * innsending, og studenten blir bedt om å gjøre arbeid som allerede er levert.
 *
 * Vedtak bæres videre: en «graded» uten activity_completion er en
 * F-vurdering, og uten den ville læringsflatene vist «Klar»/«Forfalt» for et
 * arbeidskrav studenten verken kan eller skal levere på nytt. Kun «draft»
 * (og ukjente statuser) gir ingen oppføring — da har studenten ballen selv.
 */
export function latestSubmissionStateByActivity(
  rows: readonly SubmissionStateRow[],
): ReadonlyMap<string, StudentSubmissionState> {
  const newestByActivity = new Map<string, SubmissionStateRow>();

  for (const row of rows) {
    const current = newestByActivity.get(row.activityId);
    if (!current || row.version > current.version) {
      newestByActivity.set(row.activityId, row);
    }
  }

  const states = new Map<string, StudentSubmissionState>();
  for (const [activityId, row] of newestByActivity) {
    const state = asStudentSubmissionState(row.status);
    if (state) states.set(activityId, state);
  }

  return states;
}
