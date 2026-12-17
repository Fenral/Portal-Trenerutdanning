/**
 * Attestanter er tredjeparter som ikke er brukere i portalen. Feltene deres
 * er persondata vi behandler på vegne av studenten, så de valideres strengt
 * og lagres normalisert — et nummer skrevet på fire måter skal ikke bli fire
 * ulike personer i basen.
 */
export type AttestorInput = Readonly<{
  fullName: string;
  mobile: string;
  email: string;
}>;

export type AttestorErrors = Partial<Record<keyof AttestorInput, string>>;

export type AttestorParseResult =
  | Readonly<{ ok: true; value: AttestorInput }>
  | Readonly<{ ok: false; errors: AttestorErrors }>;

/** Tillater norsk og internasjonalt format; mellomrom og bindestrek strippes. */
const MOBILE_PATTERN = /^\+?\d{8,15}$/;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function normalizeMobile(value: string): string {
  return value.replace(/[\s-]/g, "");
}

/**
 * Validerer alle felt før første feil returneres, slik at studenten kan rette
 * hele skjemaet i én runde i stedet for å oppdage feilene én etter én.
 */
export function parseAttestorInput(input: AttestorInput): AttestorParseResult {
  const fullName = input.fullName.trim().replace(/\s+/g, " ");
  const mobile = normalizeMobile(input.mobile.trim());
  const email = input.email.trim().toLowerCase();

  const errors: AttestorErrors = {};

  if (fullName.length < 2 || fullName.length > 120) {
    errors.fullName = "Skriv attestantens fulle navn (minst to tegn).";
  }

  if (!MOBILE_PATTERN.test(mobile)) {
    errors.mobile =
      "Skriv et gyldig mobilnummer, for eksempel 912 34 567 eller +47 912 34 567.";
  }

  if (!EMAIL_PATTERN.test(email) || email.length > 254) {
    errors.email = "Skriv en gyldig e-postadresse, for eksempel navn@klubb.no.";
  }

  if (Object.keys(errors).length > 0) return { ok: false, errors };

  return { ok: true, value: { fullName, mobile, email } };
}
