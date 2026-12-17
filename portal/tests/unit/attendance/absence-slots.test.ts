import { describe, expect, it } from "vitest";

import {
  absenceSlotLabels,
  noteFromSlots,
  slotsFromNote,
} from "@/features/attendance/absence-slots";

describe("absence slots", () => {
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
