/**
 * Fristene ved stryk (konte). Studieplanene gir tre forsøk på eksamen, og
 * Sivert bestemte 20.12.2026 at de to nye fristene står på eksamenen, ikke
 * på tidslinja: omtrent to og fire måneder etter den ordinære fristen.
 *
 * Portalen teller ikke forsøk og stenger ikke (beslutning 18.12.2026); den
 * viser bare datoene, så deltakeren vet hva som gjelder om det skulle trengs.
 */

/** Antall måneder mellom hver frist. */
export const RETAKE_INTERVAL_MONTHS = 2;

/** Antall nye frister etter den ordinære (forsøk 2 og 3). */
export const RETAKE_COUNT = 2;

/**
 * Samme dag og klokkeslett `months` måneder senere. Finnes ikke dagen i
 * måneden (31. mars + 2 mnd), brukes siste dag i måneden i stedet for å
 * skli over i neste.
 */
function addMonths(date: Date, months: number): Date {
  const result = new Date(date.getTime());
  const day = result.getUTCDate();
  result.setUTCDate(1);
  result.setUTCMonth(result.getUTCMonth() + months);
  const lastDay = new Date(
    Date.UTC(result.getUTCFullYear(), result.getUTCMonth() + 1, 0),
  ).getUTCDate();
  result.setUTCDate(Math.min(day, lastDay));
  return result;
}

/** Konte-fristene for en eksamen, i rekkefølge (forsøk 2, forsøk 3). */
export function retakeDeadlines(deadline: Date | string): readonly Date[] {
  const base = typeof deadline === "string" ? new Date(deadline) : deadline;
  if (Number.isNaN(base.getTime())) return [];
  return Array.from({ length: RETAKE_COUNT }, (_, index) =>
    addMonths(base, RETAKE_INTERVAL_MONTHS * (index + 1)),
  );
}

const SHORT_DATE = new Intl.DateTimeFormat("nb-NO", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "Europe/Oslo",
});

/** «13. jan. 2029 og 13. mars 2029» — til lister der plassen er knapp. */
export function retakeDeadlinesLabel(deadline: Date | string): string | null {
  const dates = retakeDeadlines(deadline).map((date) =>
    SHORT_DATE.format(date),
  );
  if (dates.length === 0) return null;
  return dates.length === 1
    ? dates[0]
    : `${dates.slice(0, -1).join(", ")} og ${dates[dates.length - 1]}`;
}
