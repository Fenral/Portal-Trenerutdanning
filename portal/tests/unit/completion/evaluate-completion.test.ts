import { describe, expect, it } from "vitest";

import {
  attendanceDisplayPercentage,
  calculateAttendance,
  meetsAttendanceRequirement,
  validateAttendanceOverride,
} from "@/features/attendance/percentage";
import { evaluateCompletion } from "@/features/completion/evaluate-completion";

/** Oppmøteport der alle samlinger er ført — brukes der oppmøtet ikke testes. */
function attendanceRatio(rawRatio: number) {
  return { rawRatio, recordedSessionCount: 6, requiredSessionCount: 6 };
}

describe("course completion", () => {
  it("requires 100 percent, 80 percent attendance, practice and university for T3", () => {
    expect(
      evaluateCompletion({
        level: 3,
        progress: 100,
        attendance: attendanceRatio(0.799),
        practiceApproved: true,
        universityCompleted: true,
      }),
    ).toEqual({ complete: false, missing: ["attendance"], adminTasks: [] });
    expect(
      evaluateCompletion({
        level: 3,
        progress: 100,
        attendance: attendanceRatio(0.8),
        practiceApproved: true,
        universityCompleted: true,
      }),
    ).toEqual({ complete: true, missing: [], adminTasks: [] });
  });

  it("never infers university completion for T2 or T3", () => {
    expect(
      evaluateCompletion({
        level: 2,
        progress: 100,
        attendance: attendanceRatio(1),
        practiceApproved: true,
        universityCompleted: null,
      }),
    ).toEqual({ complete: false, missing: ["university"], adminTasks: [] });
  });

  it("does not block T1 completion on absent Youth Drive", () => {
    expect(
      evaluateCompletion({
        level: 1,
        progress: 100,
        attendance: attendanceRatio(0.8),
        practiceApproved: true,
        universityCompleted: null,
        youthDriveSelected: true,
        youthDriveAttended: false,
      }),
    ).toEqual({
      complete: true,
      missing: [],
      adminTasks: ["invoice_youth_drive_difference"],
    });
  });

  it("compares the raw attendance ratio and never rounds a shortfall up", () => {
    // 2015/2520 = 79,96 %. Rapporten, studentflaten og lærersiden skal alle
    // vise 79 og alle si «ikke oppfylt» — ikke vise 80 ved siden av avslaget.
    const attendance = calculateAttendance([
      { plannedMinutes: 2520, presentMinutes: 2015 },
    ]);
    expect(attendance.displayPercentage).toBe(79);
    expect(attendance.ratioMet).toBe(false);
    expect(attendanceDisplayPercentage(0.7996)).toBe(79);
  });

  it("mirrors the database gate: every required session must be recorded", () => {
    // Deltakeren har 100 % på den ene samlingen som er ført, men fem av seks
    // mangler. DB-porten nekter fullføring; rapporten må si det samme.
    expect(
      meetsAttendanceRequirement({
        rawRatio: 1,
        recordedSessionCount: 1,
        requiredSessionCount: 6,
      }),
    ).toBe(false);
    expect(
      evaluateCompletion({
        level: 1,
        progress: 100,
        attendance: {
          rawRatio: 1,
          recordedSessionCount: 1,
          requiredSessionCount: 6,
        },
        practiceApproved: true,
        universityCompleted: null,
      }),
    ).toEqual({ complete: false, missing: ["attendance"], adminTasks: [] });
  });

  it("does not pass a rounded 80 that the database gate rejects", () => {
    expect(
      meetsAttendanceRequirement({
        rawRatio: 2015 / 2520,
        recordedSessionCount: 6,
        requiredSessionCount: 6,
      }),
    ).toBe(false);
  });

  it("never completes attendance for a cohort without required sessions", () => {
    expect(
      meetsAttendanceRequirement({
        rawRatio: 0,
        recordedSessionCount: 0,
        requiredSessionCount: 0,
      }),
    ).toBe(false);
  });

  it("requires administrator identity and reason for an override", () => {
    expect(() =>
      validateAttendanceOverride({ administratorId: "", reason: "Godkjent" }),
    ).toThrow("Administrator og begrunnelse er påkrevd");
    expect(
      validateAttendanceOverride({
        administratorId: "c0000000-0000-0000-0000-000000000001",
        reason: "Dokumentert gyldig fravær",
      }),
    ).toMatchObject({ reason: "Dokumentert gyldig fravær" });
  });
});
