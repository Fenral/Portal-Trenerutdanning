import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { learningPathDeadline } from "@/features/learning/study-track-data";

const day = (date: Date) => date.toISOString().slice(0, 10);

describe("fristen for læringsløpet", () => {
  it("er 1. november i kursåret når kurset er ferdig før det", () => {
    const deadline = learningPathDeadline(
      2026,
      new Date("2026-09-20T14:00:00Z"),
      new Date("2026-10-31T12:00:00Z"),
    );
    expect(day(deadline.date)).toBe("2026-11-01");
    expect(deadline.extended).toBe(false);
  });

  it("er 1. november etter siste samling når kurset går over to sesonger", () => {
    const deadline = learningPathDeadline(
      2026,
      new Date("2027-03-21T14:00:00Z"),
      new Date("2026-12-27T12:00:00Z"),
    );
    expect(day(deadline.date)).toBe("2027-11-01");
    expect(deadline.extended).toBe(false);
  });

  it("blir 1. februar året etter når 1. november er passert", () => {
    const deadline = learningPathDeadline(
      2026,
      new Date("2026-09-20T14:00:00Z"),
      new Date("2026-12-27T12:00:00Z"),
    );
    expect(day(deadline.date)).toBe("2027-02-01");
    expect(deadline.extended).toBe(true);
  });
});
