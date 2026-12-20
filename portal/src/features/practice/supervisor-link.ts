/**
 * Veileder i klubben bekrefter praksisen via en lenke uten innlogging.
 *
 * Her ligger det som ikke trenger database: levetid, lenkeformat, tekstene i
 * e-posten og hva bekreftelsen betyr for kurslæreren. Selve lenken er en
 * 256-bits tilfeldig kode; databasen ser bare sha256-hashen av den.
 */

export const SUPERVISOR_LINK_DAYS = 30;
export const SUPERVISOR_PATH = "/veileder";

/** Samme format som buildInvitationToken lager (32 byte, base64url). */
export function looksLikeSupervisorToken(value: string): boolean {
  return /^[A-Za-z0-9_-]{43}$/.test(value);
}

export function supervisorLinkExpiry(now: Date): Date {
  return new Date(now.getTime() + SUPERVISOR_LINK_DAYS * 24 * 60 * 60 * 1000);
}

export function supervisorLinkUrl(
  applicationUrl: string,
  rawToken: string,
): string {
  return `${applicationUrl.replace(/\/+$/, "")}${SUPERVISOR_PATH}/${rawToken}`;
}

export type SupervisorInput = Readonly<{ fullName: string; email: string }>;

export type SupervisorParseResult =
  | Readonly<{ ok: true; value: SupervisorInput }>
  | Readonly<{
      ok: false;
      errors: Partial<Record<keyof SupervisorInput, string>>;
    }>;

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/** Samme regler som databasen håndhever i set_practice_supervisor. */
export function parseSupervisorInput(
  input: SupervisorInput,
): SupervisorParseResult {
  const fullName = input.fullName.trim().replace(/\s+/g, " ");
  const email = input.email.trim().toLowerCase();
  const errors: Partial<Record<keyof SupervisorInput, string>> = {};

  if (fullName.length < 2 || fullName.length > 120) {
    errors.fullName = "Skriv veilederens fulle navn.";
  }
  if (!EMAIL_PATTERN.test(email) || email.length > 254) {
    errors.email = "Skriv en gyldig e-postadresse, for eksempel navn@klubb.no.";
  }

  if (Object.keys(errors).length > 0) return { ok: false, errors };
  return { ok: true, value: { fullName, email } };
}

export type SupervisorConfirmation = Readonly<{
  supervisorName: string;
  logConfirmed: boolean;
  sessionObserved: boolean;
  observedEntryId: string | null;
  comment: string | null;
  confirmedEntryCount: number;
  confirmedMinutes: number;
  confirmedAt: string;
}>;

export type SupervisorStatus = Readonly<{
  activeLink: Readonly<{
    supervisorName: string;
    supervisorEmail: string;
    createdAt: string;
    expiresAt: string;
    /** Lenken kom fra «Send hele praksisen». */
    submitsPractice: boolean;
  }> | null;
  /** «Send hele praksisen» venter på at veilederen bekrefter loggen. */
  signoffPending: boolean;
  confirmation: SupervisorConfirmation | null;
}>;

const dateFormatter = new Intl.DateTimeFormat("nb-NO", {
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: "Europe/Oslo",
});

export function formatConfirmationDate(value: string): string {
  return dateFormatter.format(new Date(value));
}

/** «Bekreftet av veileder Kari Nordmann, 3. mars 2027». */
export function confirmationBadge(
  confirmation: Pick<SupervisorConfirmation, "supervisorName" | "confirmedAt">,
): string {
  return `Bekreftet av veileder ${confirmation.supervisorName}, ${formatConfirmationDate(confirmation.confirmedAt)}`;
}

/** Hva veilederen bekreftet, i klartekst. */
export function confirmationScope(
  confirmation: Pick<
    SupervisorConfirmation,
    "logConfirmed" | "sessionObserved"
  >,
): string {
  if (confirmation.logConfirmed && confirmation.sessionObserved) {
    return "Praksisloggen og den observerte økta";
  }
  return confirmation.logConfirmed ? "Praksisloggen" : "Den observerte økta";
}

/**
 * Økter ført etter bekreftelsen er ikke bekreftet. Antallet økter kan bare
 * øke (øktene kan ikke slettes), så differansen er det som er nytt.
 */
export function entriesAfterConfirmation(
  confirmation: Pick<SupervisorConfirmation, "confirmedEntryCount">,
  currentEntryCount: number,
): number {
  return Math.max(0, currentEntryCount - confirmation.confirmedEntryCount);
}

/**
 * «Send hele praksisen»: veilederen bekrefter loggen først, så går den til
 * kurslæreren (besluttet av Sivert 20.12). Har veilederen allerede bekreftet
 * hele loggen, og ingen økter er ført etterpå, går den rett til kurslæreren.
 */
export function wholePracticeRoute(
  status: Pick<SupervisorStatus, "confirmation"> | null,
  entryCount: number,
): "teacher" | "supervisor" {
  // Uten veilederfunksjonen i databasen virker innsendingen som før.
  if (!status) return "teacher";
  const confirmation = status.confirmation;
  if (
    confirmation?.logConfirmed &&
    entriesAfterConfirmation(confirmation, entryCount) === 0
  ) {
    return "teacher";
  }
  return "supervisor";
}

export function supervisorMailText(
  input: Readonly<{
    supervisorName: string;
    studentName: string;
    url: string;
    expiresAt: string;
    submitsPractice?: boolean;
  }>,
): string {
  return [
    `Hei ${input.supervisorName},`,
    "",
    `${input.studentName} tar trenerutdanning i Norges Golfforbund og har oppgitt deg som veileder i klubben.`,
    ...(input.submitsPractice
      ? [
          `${input.studentName} har ført ferdig praksisen og sendt den til deg. Vi ber deg se over praksisloggen og bekrefte den, og eventuelt den økta du observerte.`,
          "Når du har bekreftet loggen, går praksisen videre til kurslæreren for endelig godkjenning.",
        ]
      : [
          "Vi ber deg se over praksisloggen og bekrefte den, og eventuelt den økta du observerte.",
        ]),
    "Du trenger ikke logge inn. Åpne lenken:",
    input.url,
    "",
    `Lenken virker fram til ${formatConfirmationDate(input.expiresAt)} og gjelder bare denne praksisloggen.`,
    "Ikke del den videre.",
    "",
    "Har du spørsmål, ta kontakt med deltakeren.",
    "",
    "Vennlig hilsen",
    "Norges Golfforbund",
  ].join("\n");
}
