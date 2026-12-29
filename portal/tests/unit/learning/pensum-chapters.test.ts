import { describe, expect, it } from "vitest";

import {
  chapterUrl,
  pensumChapters,
} from "@/features/learning/pensum-chapters";

const GREPET = "https://trenerloypa.vercel.app/trener-3/pensum/grepet/";

describe("kapitlene på pensumsidene", () => {
  it("finner kapitlene ut fra adressen", () => {
    expect(pensumChapters(GREPET).map(({ title }) => title)).toEqual([
      "Tre ledd per hånd",
      "Paradokset",
      "Samme face angle, ulike grep",
    ]);
  });

  it("har ingen kapitler for andre adresser", () => {
    expect(pensumChapters(null)).toEqual([]);
    expect(
      pensumChapters("https://example.org/trener-3/pensum/grepet/"),
    ).toEqual([]);
  });

  it("legger bare til et kapittel som finnes på siden", () => {
    expect(chapterUrl(GREPET, "paradokset")).toBe(`${GREPET}#paradokset`);
    expect(chapterUrl(GREPET, "//example.org")).toBe(GREPET);
    expect(chapterUrl(GREPET, null)).toBe(GREPET);
  });
});
