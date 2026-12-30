/**
 * Mentoren i klubben godkjenner praksisen via en lenke uten innlogging
 * (besluttet av Sivert 29.12.2026). «Supervisor» i koden er mentoren.
 *
 * Her ligger det som ikke trenger database: levetid, lenkeformat, teksten i
 * e-posten og hvor praksisen står. Selve lenken er en 256-bits tilfeldig kode;
 * databasen ser bare sha256-hashen av den, og deltakeren ser den aldri.
 */

export const SUPERVISOR_LINK_DAYS = 60;
export const SUPERVISOR_PATH = "/kontaktperson";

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
    errors.fullName = "Skriv kontaktpersonens fulle navn.";
  }
  if (!EMAIL_PATTERN.test(email) || email.length > 254) {
    errors.email = "Skriv en gyldig e-postadresse, for eksempel navn@klubb.no.";
  }

  if (Object.keys(errors).length > 0) return { ok: false, errors };
  return { ok: true, value: { fullName, email } };
}

export type Mentor = Readonly<{
  fullName: string;
  /** Mangler når påmeldingslista bare hadde navnet. */
  email: string | null;
  clubName: string | null;
  /** Deltakeren førte opp mentoren selv. */
  addedByStudent: boolean;
}>;

export type PracticeDecision = Readonly<{
  approved: boolean;
  byMentor: boolean;
  name: string | null;
  comment: string | null;
  decidedAt: string;
}>;

export type SupervisorStatus = Readonly<{
  activeLink: Readonly<{
    supervisorName: string;
    supervisorEmail: string;
    createdAt: string;
    expiresAt: string;
  }> | null;
  /** Praksisen er sendt, og mentoren har ikke svart. */
  signoffPending: boolean;
  mentor: Mentor | null;
  /** Siste svar, fra mentoren eller administrator. */
  decision: PracticeDecision | null;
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

/** «Godkjent av mentor Kari Nordmann, 3. mars 2027». */
export function decisionLabel(decision: PracticeDecision): string {
  const verdict = decision.approved ? "Godkjent" : "Ikke godkjent";
  const by = decision.name
    ? ` av ${decision.byMentor ? "kontaktperson " : ""}${decision.name}`
    : "";
  return `${verdict}${by}, ${formatConfirmationDate(decision.decidedAt)}`;
}

/** Hvor hele praksisen står. */
export type PracticeStage =
  "approved" | "with_mentor" | "waiting_admin" | "declined" | "ready" | "open";

export const practiceStageLabels: Readonly<Record<PracticeStage, string>> = {
  approved: "Godkjent",
  with_mentor: "Hos kontaktperson",
  waiting_admin: "Til godkjenning",
  declined: "Ikke godkjent",
  ready: "Klar til å sendes",
  open: "Ikke sendt",
};

export function practiceStage(
  input: Readonly<{
    submissionStatus: string | null;
    signoffPending: boolean;
    ready: boolean;
  }>,
): PracticeStage {
  if (input.submissionStatus?.startsWith("approved")) return "approved";
  // Sendt inn før mentoren overtok godkjenningen: administrator avgjør.
  if (input.submissionStatus === "submitted") return "waiting_admin";
  if (input.signoffPending) return "with_mentor";
  if (input.submissionStatus === "revision_required") return "declined";
  return input.ready ? "ready" : "open";
}

export function supervisorMailText(
  input: Readonly<{
    supervisorName: string;
    studentName: string;
    url: string;
    expiresAt: string;
    /** Purringen etter sju dager uten svar. */
    reminder?: boolean;
  }>,
): string {
  return [
    `Hei ${input.supervisorName},`,
    "",
    ...(input.reminder
      ? [
          `${input.studentName} venter på svaret ditt. Du står som kontaktperson, og praksisen teller ikke før du har godkjent den.`,
        ]
      : [
          `${input.studentName} tar trenerutdanning i Norges Golfforbund, og du står som kontaktperson.`,
          `Praksisen er ferdig ført, og du må godkjenne den før den teller.`,
        ]),
    "",
    "Åpne siden, les praksisrapporten og velg «Jeg godkjenner» eller «Jeg godkjenner ikke». Du trenger ikke logge inn:",
    input.url,
    "",
    `Lenken er personlig og virker fram til ${formatConfirmationDate(input.expiresAt)}. Ikke del den, heller ikke med ${input.studentName}.`,
    ...(input.reminder
      ? ["Lenken du fikk i forrige e-post, virker ikke lenger."]
      : []),
    "",
    "Vennlig hilsen",
    "Norges Golfforbund",
  ].join("\n");
}

export function supervisorMailSubject(
  studentName: string,
  reminder = false,
): string {
  return reminder
    ? `Påminnelse: godkjenn praksisen til ${studentName}`
    : `Godkjenn praksisen til ${studentName} – Trenerutdanning`;
}
