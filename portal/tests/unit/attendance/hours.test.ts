import { describe, expect, it } from "vitest";

import {
  defaultPlannedMinutes,
  plannedMinutesFor,
  absenceHoursFromMinutes,
  numericHours,
  wholeHours,
} from "@/features/attendance/hours";

describe("attendance hours", () => {
  it("rounds planned minutes to whole hours with a minimum of one", () => {
    expect(wholeHours(420)).toBe(7);
    expect(wholeHours(89)).toBe(1);
    expect(wholeHours(20)).toBe(1);
  });

  it("derives registered absence in whole hours, never negative", () => {
    expect(absenceHoursFromMinutes(420, 420)).toBe(0);
    expect(absenceHoursFromMinutes(420, 210)).toBe(4);
    expect(absenceHoursFromMinutes(420, 480)).toBe(0);
  });

  it("clamps typed hours to the range 0..maximum and rejects non-integers", () => {
    expect(numericHours("3", 7)).toBe(3);
    expect(numericHours("12", 7)).toBe(7);
    expect(numericHours("-2", 7)).toBe(0);
    expect(numericHours("2.5", 7)).toBe(0);
    expect(numericHours("abc", 7)).toBe(0);
  });
});

describe("defaultPlannedMinutes", () => {
  it("lar et webinar telle sin egen varighet i hele timer", () => {
    expect(
      defaultPlannedMinutes("2027-01-12T18:00:00Z", "2027-01-12T19:30:00Z"),
    ).toBe(120);
    expect(
      defaultPlannedMinutes("2027-01-12T18:00:00Z", "2027-01-12T18:20:00Z"),
    ).toBe(60);
  });

  it("holder på 7 timer for vanlige samlinger og ukjent tid", () => {
    expect(
      defaultPlannedMinutes("2027-03-05T08:00:00Z", "2027-03-07T14:00:00Z"),
    ).toBe(420);
    expect(defaultPlannedMinutes(null, null)).toBe(420);
  });

  it("bruker timene administrator har satt", () => {
    const weekend = {
      starts_at: "2027-03-05T08:00:00Z",
      ends_at: "2027-03-07T14:00:00Z",
    };
    expect(plannedMinutesFor({ ...weekend, planned_minutes: 1260 })).toBe(1260);
    expect(plannedMinutesFor({ ...weekend, planned_minutes: null })).toBe(420);
  });
});
