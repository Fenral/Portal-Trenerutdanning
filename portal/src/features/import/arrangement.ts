/**
 * Arrangements-ID fra påmeldingssystemet. Eksporten heter typisk
 * «attendees-215478-2026-12-19.xlsx»; tallet etter «attendees» er
 * arrangementet. Lagres på kurset, så importen kan stoppe en fil som hører
 * til et annet kurs.
 */

/** Bare sifre, 1–12 tegn. Tom streng gir null. Ugyldig gir undefined. */
export function normalizeArrangementId(
  value: string | null | undefined,
): string | null | undefined {
  const trimmed = (value ?? "").trim();
  if (trimmed === "") return null;
  return /^\d{1,12}$/.test(trimmed) ? trimmed : undefined;
}

/**
 * Finner arrangements-ID i filnavnet. Først tallet rett etter «attendees»
 * (eller «deltakere»), ellers første frittstående tall på 5–8 sifre som ikke
 * er del av en dato. Gir null når filnavnet ikke har et slikt tall.
 */
export function arrangementIdFromFileName(fileName: string): string | null {
  const base = fileName.replace(/\.[a-z0-9]+$/i, "");
  const named =
    /(?:attendees|deltakere|participants)[-_ ]+(\d{3,12})(?!\d)/i.exec(base);
  if (named) return named[1];

  // Fjern datoer (2026-12-19, 19.12.2026, 20261219) før vi leter videre.
  const withoutDates = base
    .replace(/\b\d{4}[-_.]\d{1,2}[-_.]\d{1,2}\b/g, " ")
    .replace(/\b\d{1,2}[-_.]\d{1,2}[-_.]\d{4}\b/g, " ")
    .replace(
      /(?<!\d)(19|20)\d{2}(0[1-9]|1[0-2])(0[1-9]|[12]\d|3[01])(?!\d)/g,
      " ",
    );
  const loose = /(?<!\d)(\d{5,8})(?!\d)/.exec(withoutDates);
  return loose ? loose[1] : null;
}

export type ArrangementCheck =
  | Readonly<{ ok: true; store: boolean }>
  | Readonly<{ ok: false; message: string }>;

/**
 * Kan filens arrangement importeres til kurset? Et kurs med en annen
 * arrangements-ID avvises; et annet kurs med samme ID avvises også, fordi det
 * nesten alltid betyr at samme påmelding er i ferd med å havne på to kurs.
 */
export function checkArrangement(
  input: Readonly<{
    fileArrangementId: string | null;
    courseArrangementId: string | null;
    courseTitle: string;
    otherCourseTitle: string | null;
  }>,
): ArrangementCheck {
  const { fileArrangementId, courseArrangementId } = input;
  if (!fileArrangementId) return { ok: true, store: false };

  if (courseArrangementId && courseArrangementId !== fileArrangementId) {
    return {
      ok: false,
      message: `«${input.courseTitle}» er koblet til arrangement ${courseArrangementId}, men filen gjelder arrangement ${fileArrangementId}. Velg riktig kurs eller rett arrangements-ID.`,
    };
  }
  if (input.otherCourseTitle) {
    return {
      ok: false,
      message: `Arrangement ${fileArrangementId} er allerede koblet til «${input.otherCourseTitle}». Importer til det kurset i stedet.`,
    };
  }
  return { ok: true, store: courseArrangementId !== fileArrangementId };
}

/** Feilkoden når kolonnen ikke finnes (migreringen er ikke kjørt ennå). */
export function isMissingColumnError(
  error: { code?: string; message?: string } | null,
): boolean {
  if (!error) return false;
  return (
    error.code === "42703" ||
    error.code === "PGRST204" ||
    /arrangement_id/.test(error.message ?? "")
  );
}
