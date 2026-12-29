import { describe, expect, it } from "vitest";

import { learningPathDeadline } from "@/features/learning/study-track-data";

const day = (date: Date) => date.toISOString().slice(0, 10);

describe("fristen for et læringsløp uten praksis", () => {
  it("er 1. november i kursåret når kurset er ferdig før det", () => {
    expect(
      day(learningPathDeadline(2026, new Date("2026-09-20T14:00:00Z"))),
    ).toBe("2026-11-01");
  });

  it("er 1. november etter siste samling når kurset går over to sesonger", () => {
    expect(
      day(learningPathDeadline(2026, new Date("2027-03-21T14:00:00Z"))),
    ).toBe("2027-11-01");
  });
});
