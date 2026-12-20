import { describe, expect, it } from "vitest";

import {
  retakeDeadlines,
  retakeDeadlinesLabel,
} from "@/features/exams/retake-deadlines";

describe("retakeDeadlines", () => {
  it("gir to nye frister med to måneders mellomrom", () => {
    const dates = retakeDeadlines("2028-11-13T22:59:00Z");
    expect(dates.map((date) => date.toISOString())).toEqual([
      "2029-01-13T22:59:00.000Z",
      "2029-03-13T22:59:00.000Z",
    ]);
  });

  it("bruker siste dag i måneden når dagen ikke finnes", () => {
    const dates = retakeDeadlines("2027-12-31T12:00:00Z");
    expect(dates[0].toISOString()).toBe("2028-02-29T12:00:00.000Z");
    expect(dates[1].toISOString()).toBe("2028-04-30T12:00:00.000Z");
  });

  it("gir ingen frister for en ugyldig dato", () => {
    expect(retakeDeadlines("ikke en dato")).toEqual([]);
    expect(retakeDeadlinesLabel("ikke en dato")).toBeNull();
  });

  it("skriver fristene som én kort tekst", () => {
    expect(retakeDeadlinesLabel("2028-11-13T12:00:00Z")).toBe(
      "13. jan. 2029 og 13. mars 2029",
    );
  });
});
