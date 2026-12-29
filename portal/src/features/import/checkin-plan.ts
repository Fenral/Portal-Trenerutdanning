/**
 * Forhåndsvisning av en Checkin-import (spec §12).
 *
 * Importen er ren planlegging: den leser regnearket, sammenligner med det som
 * allerede finnes, og gir administratoren en rad-for-rad-status FØR noe
 * skrives. Ingenting her rører databasen — det er hele poenget med at
 * forhåndsvisningen kan stoles på.
 *
 * Idempotens følger av at statusen utledes av en sammenligning, ikke av at
 * filen er «ny»: kjører du samme fil to ganger, er alle rader `uendret` andre
 * gang fordi det ikke lenger finnes noe å endre.
 */

export type CheckinRowStatus =
  "ny" | "oppdater" | "uendret" | "mulig_duplikat" | "avvist";

export type CheckinPerson = Readonly<{
  email: string;
  displayName: string;
  clubName: string;
  birthYear: number | null;
  /** Kjønn slik påmeldingen oppgir det (fritekst, f.eks. «Kvinne»). */
  gender?: string | null;
  /** Aktiv påmelding på valgt kursgjennomføring. */
  enrolled: boolean;
  /**
   * Har en påmelding (uansett status) på valgt kursgjennomføring. Lagringen
   * matcher profiler GLOBALT på e-post, så en profil fra et annet kurs kan
   * finnes uten å være på dette kurset — da oppretter lagringen påmeldingen,
   * og forhåndsvisningen må love nettopp det. Default: true (kursdeltaker).
   */
  onCourse?: boolean;
  /** Mentoren i klubben, som godkjenner praksisen. E-posten kan mangle. */
  mentorName?: string | null;
  mentorEmail?: string | null;
}>;

export type CheckinPlanRow = Readonly<{
  /** Radnummer i regnearket, slik administratoren ser det i Excel. */
  sheetRow: number;
  status: CheckinRowStatus;
  person: CheckinPerson | null;
  /** Felt som endres ved «oppdater». Bare felt lagringen faktisk skriver. */
  changes: readonly string[];
  /** Forklaring ved «avvist», «mulig_duplikat» og informative «uendret». */
  reason: string | null;
}>;

export type CheckinPlan = Readonly<{
  rows: readonly CheckinPlanRow[];
  counts: Readonly<Record<CheckinRowStatus, number>>;
}>;

/**
 * Kolonner vi forstår. Checkins eksport er ikke stabil på tvers av versjoner,
 * så vi aksepterer flere skrivemåter — men en kolonne vi IKKE kjenner igjen
 * avviser hele filen. Å importere en fil vi delvis forstår er farligere enn å
 * be administratoren om en fil vi forstår helt.
 */
export const COLUMN_ALIASES: Readonly<Record<string, readonly string[]>> = {
  firstName: ["fornavn"],
  lastName: ["etternavn"],
  fullName: ["navn", "deltaker"],
  email: ["e-post", "epost", "e-postadresse", "email"],
  // Checkin kaller klubbfeltet «Bedrift/organisasjon» (bekreftet av NGF).
  club: ["klubb", "klubbnavn", "organisasjon", "bedrift/organisasjon"],
  birthYear: ["fødselsår", "fodselsar", "årstall"],
  birthDate: ["fødselsdato", "fodselsdato"],
  gender: ["kjønn", "kjonn"],
  phone: ["mobil", "telefon", "mobilnummer"],
  status: ["status", "betalingsstatus", "ordrestatus"],
  eventId: ["arrangement", "arrangements-id", "arrangementsid"],
  mentorName: [
    "mentor",
    "navn på mentor",
    "navn mentor",
    "mentor navn",
    "mentors navn",
    "mentorens navn",
    "veileder",
    "navn på veileder",
  ],
  mentorEmail: [
    "e-post mentor",
    "epost mentor",
    "mentor e-post",
    "mentor epost",
    "e-post til mentor",
    "mentors e-post",
    "mentorens e-post",
    "e-post veileder",
    "veileder e-post",
  ],
};

/**
 * Kolonner i Checkins deltakereksport som vi kjenner, men bevisst ikke bruker:
 * ordre og faktura hører til betalingen, og billett har ingen verdi for NGF.
 * Venteliste-kolonnen ignoreres også: alle som står på lista importeres
 * (besluttet av Sivert 2026-12-19). De stopper derfor ikke importen slik en
 * ukjent kolonne gjør.
 */
const IGNORED_COLUMNS: readonly string[] = [
  "ordre",
  "fakturamottaker",
  "stillingstittel",
  "billett",
  "påmeldt",
  "billett – venteliste",
  "billett - venteliste",
  "venteliste",
];

export const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function normalizeHeader(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, " ");
}

function resolveColumns(header: readonly string[]): Map<string, number> {
  const columns = new Map<string, number>();
  const unknown: string[] = [];

  header.forEach((rawLabel, index) => {
    const label = normalizeHeader(rawLabel);
    if (label === "" || IGNORED_COLUMNS.includes(label)) return;

    const field = Object.keys(COLUMN_ALIASES).find((key) =>
      COLUMN_ALIASES[key].includes(label),
    );

    if (!field) {
      unknown.push(rawLabel.trim());
      return;
    }
    if (!columns.has(field)) columns.set(field, index);
  });

  if (unknown.length > 0) {
    throw new Error(
      `CHECKIN_UKJENT_KOLONNE: Ukjent kolonne i filen: ${unknown.join(", ")}. Last opp originaleksporten fra Checkin uten egne kolonner.`,
    );
  }

  const hasName = columns.has("fullName") || columns.has("firstName");
  if (!hasName || !columns.has("email") || !columns.has("club")) {
    throw new Error(
      "CHECKIN_MANGLER_KOLONNER: Filen mangler kolonner for navn, e-post eller klubb.",
    );
  }

  return columns;
}

function cell(row: readonly string[], index: number | undefined): string {
  return index === undefined ? "" : (row[index] ?? "").trim();
}

/** Excel teller dager fra 30.12.1899; Checkin kan levere datoen som tall. */
const EXCEL_EPOCH_MS = Date.UTC(1899, 11, 30);

/** Årstallet i en fødselsdato: 24.12.1990, 1990-12-24 eller Excel-serienummer. */
export function yearFromBirthDate(value: string): number | null {
  const trimmed = value.trim();
  if (trimmed === "") return null;

  const norwegian = /^\d{1,2}[./-]\d{1,2}[./-](\d{4})$/.exec(trimmed);
  if (norwegian) return Number(norwegian[1]);

  const iso = /^(\d{4})-\d{1,2}-\d{1,2}/.exec(trimmed);
  if (iso) return Number(iso[1]);

  if (/^\d{4,6}(\.\d+)?$/.test(trimmed)) {
    const serial = Number.parseFloat(trimmed);
    return new Date(
      EXCEL_EPOCH_MS + Math.floor(serial) * 86_400_000,
    ).getUTCFullYear();
  }

  return null;
}

function personFromRow(
  row: readonly string[],
  columns: Map<string, number>,
): CheckinPerson {
  const fullName = cell(row, columns.get("fullName"));
  const first = cell(row, columns.get("firstName"));
  const last = cell(row, columns.get("lastName"));
  const birthYearRaw = cell(row, columns.get("birthYear"));
  const parsedYear =
    birthYearRaw !== ""
      ? Number.parseInt(birthYearRaw, 10)
      : (yearFromBirthDate(cell(row, columns.get("birthDate"))) ?? Number.NaN);
  const gender = cell(row, columns.get("gender")).slice(0, 40);

  return {
    email: cell(row, columns.get("email")).toLowerCase(),
    displayName: (fullName || [first, last].filter(Boolean).join(" ")).replace(
      /\s+/g,
      " ",
    ),
    clubName: cell(row, columns.get("club")),
    // Speiler databasens profiles_birth_year_range (1900–2100). En verdi
    // utenfor (typisk Excel-datoserienummer) ville ellers veltet HELE
    // commit-transaksjonen med et check-brudd uten radnummer.
    birthYear:
      Number.isInteger(parsedYear) && parsedYear >= 1900 && parsedYear <= 2100
        ? parsedYear
        : null,
    gender: gender === "" ? null : gender,
    enrolled: true,
  };
}

/**
 * Mentoren på raden. En feil her stopper aldri påmeldinga: mentoren kan føres
 * opp etterpå. Det som mangler, skal synes i forhåndsvisningen.
 */
function mentorFromRow(
  row: readonly string[],
  columns: Map<string, number>,
  studentEmail: string,
): Readonly<{
  name: string | null;
  email: string | null;
  note: string | null;
}> {
  const name = cell(row, columns.get("mentorName")).replace(/\s+/g, " ");
  const email = cell(row, columns.get("mentorEmail")).toLowerCase();
  const none = { name: null, email: null };

  if (name === "" && email === "") {
    return {
      ...none,
      note:
        columns.has("mentorName") || columns.has("mentorEmail")
          ? "Mentor mangler."
          : null,
    };
  }
  if (name.length < 2 || name.length > 120) {
    return { ...none, note: "Mentoren mangler navn og ignoreres." };
  }
  if (email === "") {
    return { name, email: null, note: "Mentoren mangler e-post." };
  }
  if (!EMAIL_PATTERN.test(email) || email.length > 254) {
    return { name, email: null, note: `Ugyldig e-post til mentor: ${email}.` };
  }
  if (email === studentEmail) {
    return {
      name,
      email: null,
      note: "Mentoren har samme e-post som deltakeren. E-posten ignoreres.",
    };
  }
  return { name, email, note: null };
}

function comparableName(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, " ");
}

export function planCheckinImport(
  sheet: readonly (readonly string[])[],
  existing: readonly CheckinPerson[],
): CheckinPlan {
  const [header, ...dataRows] = sheet;
  if (!header) {
    throw new Error("CHECKIN_TOM_FIL: Filen inneholder ingen rader.");
  }

  const columns = resolveColumns(header);
  const byEmail = new Map(
    existing.map((person) => [person.email.toLowerCase(), person]),
  );
  const byNameAndClub = new Map(
    existing.map((person) => [
      `${comparableName(person.displayName)}|${comparableName(person.clubName)}`,
      person,
    ]),
  );

  const rows: CheckinPlanRow[] = [];

  // Rader vi allerede har sett i DENNE filen. Uten dette ville to rader med
  // samme e-post begge blitt «ny» i forhåndsvisningen, mens lagringen stille
  // lot siste rad vinne — forhåndsvisning og resultat skal aldri avvike.
  const emailRowInFile = new Map<string, number>();
  const nameClubRowInFile = new Map<string, number>();

  dataRows.forEach((row, index) => {
    // Regneark har nesten alltid tomme rader nederst; de er ikke feil.
    if (row.every((value) => value.trim() === "")) return;

    const sheetRow = index + 2;
    const mentor = mentorFromRow(
      row,
      columns,
      cell(row, columns.get("email")).toLowerCase(),
    );
    const person: CheckinPerson = {
      ...personFromRow(row, columns),
      mentorName: mentor.name,
      mentorEmail: mentor.email,
    };

    // Grensene under speiler databasens check-constraints på profiles.
    // Uten dem passerer raden forhåndsvisningen og velter i stedet HELE
    // commit-transaksjonen med en generisk feilmelding.
    if (person.displayName === "") {
      rows.push({
        sheetRow,
        status: "avvist",
        person: null,
        changes: [],
        reason: "Raden mangler navn.",
      });
      return;
    }

    if (
      person.displayName.trim().length < 2 ||
      person.displayName.length > 120
    ) {
      rows.push({
        sheetRow,
        status: "avvist",
        person: null,
        changes: [],
        reason: "Navnet må ha mellom 2 og 120 tegn.",
      });
      return;
    }

    if (!EMAIL_PATTERN.test(person.email) || person.email.length > 254) {
      rows.push({
        sheetRow,
        status: "avvist",
        person: null,
        changes: [],
        reason: `Ugyldig e-post: ${person.email || "(tom)"}.`,
      });
      return;
    }

    // Ugyldig fødselsår avviser ikke raden — det ignoreres, men skal synes.
    const birthYearRaw =
      cell(row, columns.get("birthYear")) ||
      cell(row, columns.get("birthDate"));
    const birthYearNote =
      birthYearRaw !== "" && person.birthYear === null
        ? `Fødselsår «${birthYearRaw}» er ugyldig og ignoreres.`
        : null;

    // Er mentoren alt registrert på kurset, mangler hen ikke.
    const registered = byEmail.get(person.email);
    const mentorNote =
      registered?.mentorEmail &&
      (!mentor.name ||
        comparableName(mentor.name) ===
          comparableName(registered.mentorName ?? ""))
        ? null
        : mentor.note;
    const note = [birthYearNote, mentorNote].filter(Boolean).join(" ") || null;

    const duplicateOfRow = emailRowInFile.get(person.email);
    if (duplicateOfRow !== undefined) {
      rows.push({
        sheetRow,
        status: "avvist",
        person: null,
        changes: [],
        reason: `Samme e-post som rad ${duplicateOfRow} i filen.`,
      });
      return;
    }
    emailRowInFile.set(person.email, sheetRow);

    const match = byEmail.get(person.email);
    const nameClubKey = `${comparableName(person.displayName)}|${comparableName(person.clubName)}`;

    if (!match) {
      // Samme navn i samme klubb, men ny e-post: sannsynligvis samme menneske
      // med ny adresse. Det skal en administrator avgjøre, ikke importen.
      const nameMatch = byNameAndClub.get(nameClubKey);
      if (nameMatch) {
        rows.push({
          sheetRow,
          status: "mulig_duplikat",
          person,
          changes: [],
          reason: `Finnes allerede med e-post ${nameMatch.email}.`,
        });
        return;
      }

      // Samme sjekk innen filen: to «ny»-rader med likt navn og klubb, men
      // ulik e-post, er sannsynligvis samme menneske to ganger.
      const nameRowInFile = nameClubRowInFile.get(nameClubKey);
      if (nameRowInFile !== undefined) {
        rows.push({
          sheetRow,
          status: "mulig_duplikat",
          person,
          changes: [],
          reason: `Samme navn og klubb som rad ${nameRowInFile} i filen.`,
        });
        return;
      }
      nameClubRowInFile.set(nameClubKey, sheetRow);

      rows.push({
        sheetRow,
        status: "ny",
        person,
        changes: [],
        reason: note,
      });
      return;
    }

    const changes: string[] = [];
    if (
      comparableName(match.displayName) !== comparableName(person.displayName)
    )
      changes.push("navn");
    if (comparableName(match.clubName) !== comparableName(person.clubName))
      changes.push("klubb");
    if (person.birthYear !== null && match.birthYear !== person.birthYear)
      changes.push("fødselsår");
    if (
      person.gender &&
      comparableName(match.gender ?? "") !== comparableName(person.gender)
    )
      changes.push("kjønn");
    // Uten e-post i fila beholdes den som er registrert på samme mentor.
    if (
      person.mentorName &&
      (comparableName(match.mentorName ?? "") !==
        comparableName(person.mentorName) ||
        (person.mentorEmail && person.mentorEmail !== match.mentorEmail))
    )
      changes.push("mentor");

    // Profilen finnes globalt, men er ikke på dette kurset: lagringen vil
    // oppdatere profilen og opprette påmeldingen. Det skal forhåndsvisningen
    // love — ikke «ny» (som lyver om at profilen ikke finnes) eller «uendret»
    // (som skjuler at en påmelding opprettes).
    const onCourse = match.onCourse ?? true;
    if (!onCourse) {
      rows.push({
        sheetRow,
        status: "oppdater",
        person,
        changes,
        reason: ["Finnes i registeret fra før og meldes på kurset.", note]
          .filter(Boolean)
          .join(" "),
      });
      return;
    }

    // Lagringen (commit_checkin_import) oppretter bare MANGLENDE påmeldinger
    // og gjenåpner aldri en eksisterende. En inaktiv påmelding er derfor
    // informasjon til administratoren — ikke en endring vi kan love.
    rows.push({
      sheetRow,
      status: changes.length > 0 ? "oppdater" : "uendret",
      person,
      changes,
      reason:
        [
          match.enrolled
            ? null
            : "Påmeldingen er ikke aktiv og endres ikke av importen.",
          note,
        ]
          .filter(Boolean)
          .join(" ") || null,
    });
  });

  const counts: Record<CheckinRowStatus, number> = {
    ny: 0,
    oppdater: 0,
    uendret: 0,
    mulig_duplikat: 0,
    avvist: 0,
  };
  for (const row of rows) counts[row.status] += 1;

  return { rows, counts };
}
