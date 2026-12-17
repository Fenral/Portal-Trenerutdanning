import { describe, expect, it } from "vitest";

import { matrixCell, matrixRowTotal } from "@/features/attendance/matrix";

describe("attendance matrix cells", () => {
  it("shows a dash when attendance is not recorded", () => {
    expect(matrixCell(undefined)).toEqual({
      state: "unrecorded",
      symbol: "—",
      label: "Ikke ført",
    });
  });

  it("shows present when all planned minutes are attended", () => {
    expect(matrixCell({ plannedMinutes: 420, presentMinutes: 420 })).toEqual({
      state: "present",
      symbol: "✓",
      label: "Til stede",
    });
  });

  it("shows partial absence in whole hours", () => {
    expect(matrixCell({ plannedMinutes: 420, presentMinutes: 210 })).toEqual({
      state: "partial",
      symbol: "△",
      label: "4 t fravær",
    });
    expect(matrixCell({ plannedMinutes: 420, presentMinutes: 360 })).toEqual({
      state: "partial",
      symbol: "△",
      label: "1 t fravær",
    });
  });

  it("shows full absence when no minutes are attended", () => {
    expect(matrixCell({ plannedMinutes: 420, presentMinutes: 0 })).toEqual({
      state: "absent",
      symbol: "✕",
      label: "Fraværende",
    });
  });
});

describe("attendance matrix row total", () => {
  it("is unrecorded when no sessions are recorded", () => {
    expect(matrixRowTotal([undefined, undefined])).toEqual({
      recorded: false,
      complete: false,
      recordedCount: 0,
      sessionCount: 2,
      percentage: 0,
      meetsRequirement: false,
    });
  });

  it("meets the requirement at 80 percent when every session is recorded", () => {
    const total = matrixRowTotal([
      { plannedMinutes: 300, presentMinutes: 240 },
      { plannedMinutes: 300, presentMinutes: 240 },
    ]);
    expect(total).toEqual({
      recorded: true,
      complete: true,
      recordedCount: 2,
      sessionCount: 2,
      percentage: 80,
      meetsRequirement: true,
    });
  });

  it("never claims the requirement while sessions are unrecorded", () => {
    // Speiler DB-porten try_complete_enrollment: alle samlinger må være
    // ført FØR 80 %-kravet kan regnes som oppfylt.
    const total = matrixRowTotal([
      { plannedMinutes: 300, presentMinutes: 300 },
      undefined,
    ]);
    expect(total).toEqual({
      recorded: true,
      complete: false,
      recordedCount: 1,
      sessionCount: 2,
      percentage: 100,
      meetsRequirement: false,
    });
  });

  it("fails the requirement below 80 percent", () => {
    const total = matrixRowTotal([
      { plannedMinutes: 420, presentMinutes: 210 },
      { plannedMinutes: 420, presentMinutes: 0 },
      undefined,
    ]);
    expect(total).toEqual({
      recorded: true,
      complete: false,
      recordedCount: 2,
      sessionCount: 3,
      percentage: 25,
      meetsRequirement: false,
    });
  });
});
