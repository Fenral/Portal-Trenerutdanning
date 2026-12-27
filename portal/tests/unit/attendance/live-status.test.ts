import { describe, expect, it } from "vitest";

import { attendanceSnapshot } from "@/features/attendance/live-status";

const session = {
  starts_at: "2027-02-05T08:00:00Z",
  ends_at: "2027-02-05T15:00:00Z",
};
const record = {
  session_id: "s1",
  present_minutes: 420,
  updated_at: "2027-02-05T14:55:00Z",
};

describe("attendanceSnapshot", () => {
  it.each([
    ["før samlingen", "2027-02-05T07:59:00Z", false],
    ["under samlingen", "2027-02-05T14:55:00Z", true],
    ["samme kveld", "2027-02-05T20:00:00Z", true],
    ["dagen etter", "2027-02-06T08:00:00Z", false],
  ])("spør ofte bare rundt samlingen: %s", (_, now, live) => {
    expect(attendanceSnapshot([], [session], new Date(now)).live).toBe(live);
  });

  it("får ny versjon når fraværet endres", () => {
    const now = new Date("2027-02-05T14:56:00Z");
    expect(attendanceSnapshot([record], [], now).version).not.toBe(
      attendanceSnapshot([{ ...record, present_minutes: 300 }], [], now)
        .version,
    );
  });
});
