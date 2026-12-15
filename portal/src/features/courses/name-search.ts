/**
 * Navnesøk i deltakerlister.
 *
 * Søket er bevisst tolerant: en kurslærer som leter etter «Røed» skal finne
 * henne selv om hen skriver «roed» eller «ROED». Norske navn har æ, ø og å,
 * og et søk som krever riktig tastetrykk på dem er et søk som feiler når man
 * har det travelt.
 *
 * Treff gis på ordstart, ikke midt i ord: «berg» finner «Emil Berg», men
 * «rik» skal ikke finne «Fredrikke». Ellers blir lange lister støyete.
 */

const FOLDED: Readonly<Record<string, string>> = {
  æ: "ae",
  ø: "o",
  å: "a",
};

export function foldName(value: string): string {
  return value
    .toLowerCase()
    .replace(/[æøå]/g, (character) => FOLDED[character] ?? character)
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .trim();
}

export function matchesName(fullName: string, query: string): boolean {
  // Søkestrengen deles i ord den også. Uten det ble hvert navneord
  // sammenlignet med HELE søket, og «Amalie Solberg» fant ikke Amalie
  // Solberg — å skrive hele navnet er den mest naturlige måten å søke på.
  const needles = foldName(query).split(/\s+/).filter(Boolean);
  if (needles.length === 0) return true;

  const parts = foldName(fullName).split(/\s+/);
  return needles.every((needle) =>
    parts.some((part) => part.startsWith(needle)),
  );
}
