import { describe, expect, it } from "vitest";

import {
  absenceSlotLabels,
  noteFromSlots,
  slotScheduleStart,
  slotsFromNote,
} from "@/features/attendance/absence-slots";

describe("absence slots", () => {
  it("har timeplan når timene får plass på én dag", () => {
    const start = "2027-03-05T08:00:00Z";
    const sunday = "2027-03-07T14:00:00Z";
    expect(slotScheduleStart(start, sunday, 420)).toBe(start);
    expect(slotScheduleStart(start, sunday, 1260)).toBeNull();
    // 23.30 norsk tid samme dag, men neste dag i UTC er ikke et skille.
    expect(slotScheduleStart(start, "2027-03-05T22:30:00Z", 600)).toBe(start);
  });

  // 09:00 norsk vintertid
  const labels = absenceSlotLabels("2026-02-15T08:00:00Z", 7);

  it("deler samlingen i hele timer i norsk tid", () => {
    expect(labels).toEqual([
      "09–10",
      "10–11",
      "11–12",
      "12–13",
      "13–14",
      "14–15",
      "15–16",
    ]);
  });

  it("lagrer og leser markerte timer som notat", () => {
    const note = noteFromSlots(labels, [4, 0]);
    expect(note).toBe("09–10, 13–14");
    expect(slotsFromNote(note, labels)).toEqual([0, 4]);
  });

  it("tolker fritekst som ingen markerte timer", () => {
    expect(slotsFromNote("fredag etter lunsj", labels)).toEqual([]);
    expect(slotsFromNote("", labels)).toEqual([]);
  });
});
