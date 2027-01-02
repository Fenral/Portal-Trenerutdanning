import { findGolfClub } from "@/features/locations/golf-clubs";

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
  /** Mobilnummeret. Nok sammen med navn og e-post. */
  phone?: string | null;
  birthYear: number | null;
  /** Kjønn slik påmeldingen oppgir det (fritekst, f.eks. «Kvinne»). */
  gender?: string | null;
  /** Den i klubben som meldte på, når lista oppgir det. */
  contactName?: string | null;
  contactEmail?: string | null;
  /** Aktiv påmelding på valgt kursgjennomføring. */
  enrolled: boolean;
  /**
   * Har en påmelding (uansett status) på valgt kursgjennomføring. Lagringen
   * matcher profiler GLOBALT på e-post, så en profil fra et annet kurs kan
   * finnes uten å være på dette kurset — da oppretter lagringen påmeldingen,
   * og forhåndsvisningen må love nettopp det. Default: true (kursdeltaker).
   */
  onCourse?: boolean;
  /** Kurset personen alt er på, når det stenger for dette (Trener 1–3). */
  otherCourse?: string | null;
  /** Mentoren i klubben, som godkjenner praksisen. E-posten kan mangle. */
  mentorName?: string | null;
  mentorEmail?: string | null;
}>;

export type CheckinPlanRow = Readonly<{
  /** Radnummer i regnearket, slik administratoren ser det i Excel. */
  sheetRow: number;
  status: CheckinRowStatus;
  /** Navnet i fila, også på rader som ikke kan meldes på. */
  name: string;
  person: CheckinPerson | null;
  /** Felt som endres ved «oppdater». Bare felt lagringen faktisk skriver. */
  changes: readonly string[];
  /** Forklaring ved «avvist», «mulig_duplikat» og informative «uendret». */
  reason: string | null;
  /** Deltakeren kan ikke meldes på før e-posten er på plass. */
  problem?: "email";
  /** Raden importeres, men noe ser feil ut. */
  flagged?: boolean;
}>;

export type CheckinPlan = Readonly<{
  rows: readonly CheckinPlanRow[];
  counts: Readonly<Record<CheckinRowStatus, number>>;
  /** Kolonner i filen som ikke leses, slik de heter der. */
  unreadColumns: readonly string[];
  /** Filen har ingen kolonne for mobil. Deltakerne meldes på likevel. */
  missingPhoneColumn: boolean;
  /** Minst én klubb er hentet fra fakturamottakeren. */
  clubFromInvoice: boolean;
}>;

/**
 * Kolonner vi forstår. Checkins eksport er ikke stabil på tvers av versjoner,
 * så vi godtar flere skrivemåter. Navn, e-post og mobil er nok (Sivert
 * 02.01.2027). Andre kolonner leses ikke, og forhåndsvisningen sier hvilke.
 */
export const COLUMN_ALIASES: Readonly<Record<string, readonly string[]>> = {
  firstName: ["fornavn"],
  lastName: ["etternavn"],
  fullName: ["navn", "deltaker"],
  email: ["e-post", "epost", "e-postadresse", "email"],
  // Checkin kaller klubbfeltet «Bedrift/organisasjon» (bekreftet av NGF).
  club: ["klubb", "klubbnavn", "organisasjon", "bedrift/organisasjon"],
  // Klubben betaler ofte, og da står den her og ikke i klubbfeltet.
  invoiceTo: ["fakturamottaker"],
  birthYear: ["fødselsår", "fodselsar", "årstall"],
  birthDate: ["fødselsdato", "fodselsdato"],
  gender: ["kjønn", "kjonn"],
  phone: ["mobil", "telefon", "mobilnummer"],
  status: ["status", "betalingsstatus", "ordrestatus"],
  // Klubben melder på, så kontakten er en annen enn deltakeren.
  contactName: [
    "kontaktperson",
    "klubbkontakt",
    "påmeldt av",
    "bestiller",
    "navn kontaktperson",
  ],
  contactEmail: [
    "kontaktperson e-post",
    "e-post kontaktperson",
    "kontakt e-post",
    "klubbkontakt e-post",
    "e-post klubbkontakt",
    "bestiller e-post",
    "e-post bestiller",
    "påmeldt av e-post",
  ],
  eventId: ["arrangement", "arrangements-id", "arrangementsid"],
  // «Kontaktperson» alene er klubbens kontakt, så praksisen har egne navn.
  // «Mentor» og «veileder» står i eldre filer.
  mentorName: [
    "kontaktperson praksis",
    "kontaktperson i praksis",
    "navn kontaktperson praksis",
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
    "kontaktperson praksis e-post",
    "kontaktperson praksis epost",
    "kontaktperson i praksis e-post",
    "e-post kontaktperson praksis",
    "epost kontaktperson praksis",
    "e-post kontaktperson i praksis",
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
 * (besluttet av Sivert 2026-12-19). De nevnes ikke i forhåndsvisningen slik
 * en ukjent kolonne gjør.
 */
const IGNORED_COLUMNS: readonly string[] = [
  "ordre",
  "stillingstittel",
  "billett",
  "påmeldt",
  "billett – venteliste",
  "billett - venteliste",
  "venteliste",
];

export const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/** Skrivefeil i vanlige e-postdomener. Raden importeres, men flagges. */
const DOMAIN_TYPOS: Readonly<Record<string, string>> = {
  "gmail.no": "gmail.com",
  "gmail.co": "gmail.com",
  "gmail.con": "gmail.com",
  "gmail.cm": "gmail.com",
  "gmial.com": "gmail.com",
  "gmai.com": "gmail.com",
  "gmal.com": "gmail.com",
  "gamil.com": "gmail.com",
  "gmaill.com": "gmail.com",
  "hotmail.con": "hotmail.com",
  "hotmial.com": "hotmail.com",
  "hotmai.com": "hotmail.com",
  "homail.com": "hotmail.com",
  "outlok.com": "outlook.com",
  "outlook.con": "outlook.com",
  "icloud.con": "icloud.com",
  "iclod.com": "icloud.com",
  "yaho.com": "yahoo.com",
  "yahoo.con": "yahoo.com",
  "onlin.no": "online.no",
};

/** «kari@gmial.com» → «kari@gmail.com», eller null når adressen ser bra ut. */
export function suggestedEmail(email: string): string | null {
  const [name, domain] = email.split("@");
  const correct = DOMAIN_TYPOS[domain ?? ""];
  return correct ? `${name}@${correct}` : null;
}

export function normalizeHeader(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, " ");
}

function resolveColumns(header: readonly string[]): Readonly<{
  columns: Map<string, number>;
  unread: readonly string[];
}> {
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

  const hasName = columns.has("fullName") || columns.has("firstName");
  if (!hasName || !columns.has("email")) {
    throw new Error(
      "CHECKIN_MANGLER_KOLONNER: Filen mangler kolonner for navn eller e-post.",
    );
  }

  return { columns, unread: unknown };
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

/**
 * Klubben når klubbfeltet er tomt: den som får fakturaen, hvis det er en klubb
 * vi kjenner. Andre betalere (bedrift, skole, deltakeren selv) brukes ikke.
 */
function clubFromInvoice(value: string): string {
  return /golf|\bgk\b/i.test(value) ? (findGolfClub(value)?.name ?? "") : "";
}

/** «+47 900 00 000» og «90000000» er samme nummer. */
export function comparablePhone(value: string | null | undefined): string {
  return (value ?? "").replace(/[^\d+]/g, "").replace(/^(\+47|0047)/, "");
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
  const contactEmail = cell(row, columns.get("contactEmail")).toLowerCase();

  return {
    email: cell(row, columns.get("email")).toLowerCase(),
    displayName: (fullName || [first, last].filter(Boolean).join(" ")).replace(
      /\s+/g,
      " ",
    ),
    clubName: cell(row, columns.get("club")),
    phone: cell(row, columns.get("phone")).slice(0, 40).trim() || null,
    // Speiler databasens profiles_birth_year_range (1900–2100). En verdi
    // utenfor (typisk Excel-datoserienummer) ville ellers veltet HELE
    // commit-transaksjonen med et check-brudd uten radnummer.
    birthYear:
      Number.isInteger(parsedYear) && parsedYear >= 1900 && parsedYear <= 2100
        ? parsedYear
        : null,
    gender: gender === "" ? null : gender,
    contactName:
      cell(row, columns.get("contactName")).slice(0, 120).trim() || null,
    contactEmail:
      contactEmail.length <= 254 && EMAIL_PATTERN.test(contactEmail)
        ? contactEmail
        : null,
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
          ? "Kontaktperson mangler."
          : null,
    };
  }
  if (name.length < 2 || name.length > 120) {
    return { ...none, note: "Kontaktpersonen mangler navn og ignoreres." };
  }
  if (email === "") {
    return { name, email: null, note: "Kontaktpersonen mangler e-post." };
  }
  if (!EMAIL_PATTERN.test(email) || email.length > 254) {
    return {
      name,
      email: null,
      note: `Ugyldig e-post til kontaktperson: ${email}.`,
    };
  }
  if (email === studentEmail) {
    return {
      name,
      email: null,
      note: "Kontaktpersonen har samme e-post som deltakeren. E-posten ignoreres.",
    };
  }
  return { name, email, note: null };
}

/**
 * Samme navn i samme klubb, eller med samme mobil, er trolig samme menneske.
 * Uten klubb og mobil er navnet alt vi har.
 */
function samePersonKeys(person: CheckinPerson): string[] {
  const name = comparableName(person.displayName);
  const club = comparableName(person.clubName);
  const phone = comparablePhone(person.phone);
  const keys = [
    ...(club ? [`${name}|klubb|${club}`] : []),
    ...(phone ? [`${name}|mobil|${phone}`] : []),
  ];
  return keys.length > 0 ? keys : [`${name}|`];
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

  const { columns, unread } = resolveColumns(header);
  // Checkin gir en fil med bare overskrifter når arrangementet er tomt eller
  // et filter skjuler alle. Det skal ikke se ut som en import uten endringer.
  if (dataRows.every((row) => row.every((value) => value.trim() === ""))) {
    throw new Error(
      "CHECKIN_INGEN_DELTAKERE: Filen har overskrifter, men ingen deltakere. Sjekk at riktig arrangement er valgt i Checkin, og at ingen filtre er på.",
    );
  }
  const byEmail = new Map(
    existing.map((person) => [person.email.toLowerCase(), person]),
  );
  const samePerson = new Map(
    existing.flatMap((person) =>
      samePersonKeys(person).map((key) => [key, person] as const),
    ),
  );

  const rows: CheckinPlanRow[] = [];
  let usedInvoiceClub = false;

  // Rader vi allerede har sett i DENNE filen. Uten dette ville to rader med
  // samme e-post begge blitt «ny» i forhåndsvisningen, mens lagringen stille
  // lot siste rad vinne — forhåndsvisning og resultat skal aldri avvike.
  const emailRowInFile = new Map<string, number>();
  const samePersonRowInFile = new Map<string, number>();
  const nameRowInFile = new Map<string, number>();

  dataRows.forEach((row, index) => {
    // Regneark har nesten alltid tomme rader nederst; de er ikke feil.
    if (row.every((value) => value.trim() === "")) return;

    const sheetRow = index + 2;
    const mentor = mentorFromRow(
      row,
      columns,
      cell(row, columns.get("email")).toLowerCase(),
    );
    const fromFile: CheckinPerson = {
      ...personFromRow(row, columns),
      mentorName: mentor.name,
      mentorEmail: mentor.email,
    };
    // En klubb deltakeren alt er registrert med, veier tyngre enn fakturaen.
    const invoiceClub =
      fromFile.clubName === "" && !byEmail.get(fromFile.email)?.clubName
        ? clubFromInvoice(cell(row, columns.get("invoiceTo")))
        : "";
    if (invoiceClub) usedInvoiceClub = true;
    const person: CheckinPerson = invoiceClub
      ? { ...fromFile, clubName: invoiceClub }
      : fromFile;

    // Grensene under speiler databasens check-constraints på profiles.
    // Uten dem passerer raden forhåndsvisningen og velter i stedet HELE
    // commit-transaksjonen med en generisk feilmelding.
    if (person.displayName === "") {
      rows.push({
        sheetRow,
        name: person.displayName,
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
        name: person.displayName,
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
        name: person.displayName,
        status: "avvist",
        person: null,
        changes: [],
        problem: "email",
        reason: person.email
          ? `Ugyldig e-post: ${person.email}. Meldes ikke på før den er rettet.`
          : "Mangler e-post. Meldes ikke på før den er på plass.",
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

    const contactRaw = cell(row, columns.get("contactEmail"));
    const suggestion = suggestedEmail(person.email);
    const phoneDigits = comparablePhone(person.phone).replace(/\D/g, "");
    const phoneNote = person.phone
      ? phoneDigits.length < 8
        ? `Sjekk mobilnummeret: ${person.phone}.`
        : null
      : !columns.has("phone") || byEmail.get(person.email)?.phone
        ? null
        : "Mangler mobilnummer.";
    const sameNameRow = nameRowInFile.get(comparableName(person.displayName));
    // Ting å se på. De stopper ikke raden.
    const warning =
      [
        suggestion ? `Sjekk e-posten: mente de ${suggestion}?` : null,
        sameNameRow !== undefined
          ? `Samme navn som rad ${sameNameRow}, med en annen e-post.`
          : null,
        // Navnet står på diplomet, så en skrivefeil skal synes her.
        /^\p{Ll}/u.test(person.displayName)
          ? "Navnet har liten forbokstav."
          : null,
        birthYearNote,
        phoneNote,
        contactRaw !== "" && !person.contactEmail
          ? `E-posten til klubbkontakten er ugyldig: ${contactRaw}.`
          : null,
      ]
        .filter(Boolean)
        .join(" ") || null;
    // Er mentoren alt registrert på kurset, mangler hen ikke.
    const registered = byEmail.get(person.email);
    const mentorNote =
      registered?.mentorEmail &&
      (!mentor.name ||
        comparableName(mentor.name) ===
          comparableName(registered.mentorName ?? ""))
        ? null
        : mentor.note;
    const note = [warning, mentorNote].filter(Boolean).join(" ") || null;
    const flagged = warning !== null;

    const duplicateOfRow = emailRowInFile.get(person.email);
    if (duplicateOfRow !== undefined) {
      rows.push({
        sheetRow,
        name: person.displayName,
        status: "avvist",
        person: null,
        changes: [],
        reason: `Samme e-post som rad ${duplicateOfRow} i filen.`,
      });
      return;
    }
    emailRowInFile.set(person.email, sheetRow);
    if (sameNameRow === undefined) {
      nameRowInFile.set(comparableName(person.displayName), sheetRow);
    }

    const match = byEmail.get(person.email);
    const personKeys = samePersonKeys(person);

    if (!match) {
      // Samme navn i samme klubb, men ny e-post: sannsynligvis samme menneske
      // med ny adresse. Det skal en administrator avgjøre, ikke importen.
      const nameMatch = personKeys
        .map((key) => samePerson.get(key))
        .find(Boolean);
      if (nameMatch) {
        rows.push({
          sheetRow,
          name: person.displayName,
          status: "mulig_duplikat",
          person,
          changes: [],
          reason: `Finnes allerede med e-post ${nameMatch.email}.`,
        });
        return;
      }

      // Samme sjekk innen filen: to «ny»-rader med likt navn og klubb, men
      // ulik e-post, er sannsynligvis samme menneske to ganger.
      const sameRow = personKeys
        .map((key) => samePersonRowInFile.get(key))
        .find((found) => found !== undefined);
      if (sameRow !== undefined) {
        rows.push({
          sheetRow,
          name: person.displayName,
          status: "mulig_duplikat",
          person,
          changes: [],
          reason: `Trolig samme person som rad ${sameRow} i filen.`,
        });
        return;
      }
      for (const key of personKeys) samePersonRowInFile.set(key, sheetRow);

      rows.push({
        sheetRow,
        name: person.displayName,
        status: "ny",
        person,
        changes: [],
        reason: note,
        flagged,
      });
      return;
    }

    const changes: string[] = [];
    if (
      comparableName(match.displayName) !== comparableName(person.displayName)
    )
      changes.push("navn");
    // Tomt i fila betyr «ikke oppgitt»: det som er registrert, beholdes.
    if (
      person.clubName &&
      comparableName(match.clubName) !== comparableName(person.clubName)
    )
      changes.push("klubb");
    if (
      person.phone &&
      comparablePhone(match.phone) !== comparablePhone(person.phone)
    )
      changes.push("mobil");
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
      changes.push("kontaktperson");

    // Profilen finnes globalt, men er ikke på dette kurset: lagringen vil
    // oppdatere profilen og opprette påmeldingen. Det skal forhåndsvisningen
    // love — ikke «ny» (som lyver om at profilen ikke finnes) eller «uendret»
    // (som skjuler at en påmelding opprettes).
    const onCourse = match.onCourse ?? true;
    if (!onCourse && match.otherCourse) {
      // Ett kurs om gangen på Trener 1–3 (Sivert 02.01.2027). Databasen
      // avviser det samme (ENROLLMENT_ALREADY_ACTIVE).
      rows.push({
        sheetRow,
        name: person.displayName,
        status: "avvist",
        person: null,
        changes: [],
        reason: `Er alt på ${match.otherCourse}. Meldes ikke på to kurs samtidig.`,
      });
      return;
    }
    if (!onCourse) {
      rows.push({
        sheetRow,
        name: person.displayName,
        status: "oppdater",
        person,
        changes,
        reason: ["Finnes i registeret fra før og meldes på kurset.", note]
          .filter(Boolean)
          .join(" "),
        flagged,
      });
      return;
    }

    // Lagringen (commit_checkin_import) oppretter bare MANGLENDE påmeldinger
    // og gjenåpner aldri en eksisterende. En inaktiv påmelding er derfor
    // informasjon til administratoren — ikke en endring vi kan love.
    rows.push({
      sheetRow,
      name: person.displayName,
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
      flagged,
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

  return {
    rows,
    counts,
    unreadColumns: unread,
    missingPhoneColumn: !columns.has("phone"),
    clubFromInvoice: usedInvoiceClub,
  };
}
