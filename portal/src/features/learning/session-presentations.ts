import type { SupabaseClient } from "@supabase/supabase-js";

import type { CourseLevel } from "@/features/courses/season";

/**
 * Presentasjonene som brukes på samlingene, per nivå og samlingsnummer
 * (slik `sessionNumbers` teller: ungdomsdriven har ikke nummer). Både
 * kurslæreren og deltakerne finner dem på samlingssiden (Sivert 29.12.2026).
 * Dette er standardlenkene. Kurslærer og administrator kan sette en egen
 * lenke på samlingen, og vente med å vise den (Sivert 02.01.2027). Trener 3
 * har ingen standard og får lenken der.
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

export type SessionPresentation = Readonly<{
  /** Lenken som gjelder: egen, ellers standarden for nivået. */
  url: string | null;
  /** Vises den for deltakerne? */
  visible: boolean;
}>;

export async function loadSessionPresentation(
  client: SupabaseClient,
  sessionId: string,
  defaultUrl: string | null,
): Promise<SessionPresentation> {
  const { data, error } = await client.rpc("get_session_presentation", {
    target_session_id: sessionId,
  });
  if (error) throw new Error(`PRESENTATION_QUERY_FAILED:${error.message}`);
  const row = (
    (data ?? []) as { url: string | null; is_visible: boolean }[]
  )[0];
  return {
    url: row?.url ?? defaultUrl,
    visible: row?.is_visible ?? true,
  };
}

/**
 * Lenken slik den lagres. Tomt felt, eller standardlenken uendret, lagres som
 * null, så samlingen følger standarden videre. `undefined` = ugyldig lenke.
 */
export function parsePresentationUrl(
  value: string,
  defaultUrl: string | null,
): string | null | undefined {
  let url = value.trim();
  if (!url) return null;
  if (!/^https?:\/\//i.test(url)) url = `https://${url}`;
  if (url === defaultUrl) return null;
  return url.length <= 500 && /^https:\/\/[^\s]+\.[^\s]+$/.test(url)
    ? url
    : undefined;
}
