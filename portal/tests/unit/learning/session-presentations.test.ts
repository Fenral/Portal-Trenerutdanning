import { describe, expect, it } from "vitest";

import {
  courseLevelOf,
  sessionPresentationUrl,
} from "@/features/learning/session-presentations";

describe("sessionPresentationUrl", () => {
  it("gir presentasjonen for nivå og samlingsnummer", () => {
    expect(sessionPresentationUrl("T1", 2)).toBe(
      "https://trenerloypa.vercel.app/trener-1/samling-2",
    );
    expect(sessionPresentationUrl("T2", 3)).toBe(
      "https://trenerloypa.vercel.app/trener-2/samling-3",
    );
  });

  it("gir null når det ikke finnes noen presentasjon", () => {
    expect(sessionPresentationUrl("T3", 1)).toBeNull();
    expect(sessionPresentationUrl("T1", 3)).toBeNull();
    expect(sessionPresentationUrl("T2", null)).toBeNull();
    expect(sessionPresentationUrl(courseLevelOf("X9"), 1)).toBeNull();
  });
});
