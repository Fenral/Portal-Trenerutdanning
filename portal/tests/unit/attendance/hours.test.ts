import { describe, expect, it } from "vitest";

import {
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
