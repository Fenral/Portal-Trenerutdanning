import type { CourseLevel } from "@/features/courses/season";

/**
 * Presentasjonene som brukes på samlingene, per nivå og samlingsnummer
 * (slik `sessionNumbers` teller: ungdomsdriven har ikke nummer). Både
 * kurslæreren og deltakerne finner dem på samlingssiden (Sivert 29.12.2026).
 * Trener 3 legges til når presentasjonene er klare.
 */
const PRESENTATIONS: Readonly<
  Record<CourseLevel, Readonly<Record<number, string>>>
> = {
  T1: {
    1: "https://trenerloypa.vercel.app/trener-1/samling-1",
    2: "https://trenerloypa.vercel.app/trener-1/samling-2",
  },
  T2: {
    1: "https://trenerloypa.vercel.app/trener-2/samling-1",
    2: "https://trenerloypa.vercel.app/trener-2/samling-2",
    3: "https://trenerloypa.vercel.app/trener-2/samling-3",
  },
  T3: {},
};

export function courseLevelOf(code: unknown): CourseLevel | null {
  return code === "T1" || code === "T2" || code === "T3" ? code : null;
}

/** Lenken til presentasjonen for samling nr. `number` på nivået, eller null. */
export function sessionPresentationUrl(
  level: CourseLevel | null,
  number: number | null,
): string | null {
  if (!level || number === null) return null;
  return PRESENTATIONS[level][number] ?? null;
}
