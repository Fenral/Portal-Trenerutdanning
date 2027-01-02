import { describe, expect, it } from "vitest";

import { isTemplateRun } from "@/features/courses/move-targets";
import {
  EXPIRED_REASON,
  missingText,
  toCandidate,
  type UnfinishedRow,
} from "@/features/courses/pick-up";

const row: UnfinishedRow = {
  enrollment_id: "e1",
  name: "Mina Eide",
  club: "Fana GK",
  course_run_id: "c1",
  course_title: "Trener 1 · Fana GK",
  course_year: 2025,
  ends_on: "2025-09-20",
  quit: false,
  attendance_met: false,
  attendance_recorded: true,
  attendance_percentage: 60,
  pensum_done: 8,
  pensum_total: 11,
  practice_met: false,
  missing_exams: [],
  failed_exams: [],
  open_until: "2026-05-01T21:59:00Z",
  expired: false,
  other_course: null,
};

describe("hent opp fra tidligere kurs", () => {
  it("sier hva som mangler, og bare det", () => {
    expect(missingText(row)).toBe("Oppmøte 60 %, pensum 8 av 11, praksis");
    expect(
      missingText({
        ...row,
        attendance_met: true,
        pensum_done: 11,
        practice_met: true,
        missing_exams: ["Eksamen 2"],
      }),
    ).toBe("Eksamen 2");
  });

  it("skiller mellom fravær og oppmøte som ikke er ført", () => {
    const only = { ...row, pensum_done: 11, practice_met: true };
    expect(missingText({ ...only, attendance_recorded: false })).toBe(
      "Oppmøte ikke ført",
    );
    expect(missingText({ ...only, attendance_percentage: 91 })).toBe(
      "Oppmøte 91 % (ikke ferdig ført)",
    );
  });

  it("viser året når kurset ikke har det i navnet", () => {
    expect(toCandidate(row).courseLabel).toBe("Trener 1 · Fana GK 2025");
    expect(
      toCandidate({ ...row, course_title: "Trener 2 · 2025" }).courseLabel,
    ).toBe("Trener 2 · 2025");
  });

  it("stopper den som er for sen, eller alt går på et annet kurs", () => {
    expect(toCandidate(row).blocked).toBeNull();
    expect(toCandidate({ ...row, expired: true }).blocked).toBe(EXPIRED_REASON);
    expect(
      toCandidate({ ...row, other_course: "Trener 2 · 2027" }).blocked,
    ).toBe("Er alt på Trener 2 · 2027");
  });

  it("sier ikke at den som har sluttet, kan levere på det gamle kurset", () => {
    expect(toCandidate(row).openUntil).not.toBeNull();
    expect(toCandidate({ ...row, quit: true }).openUntil).toBeNull();
  });

  it("kjenner igjen malkursene", () => {
    expect(isTemplateRun("Trener 1 · mal")).toBe(true);
    expect(isTemplateRun("Trener 1 · Malvik GK")).toBe(false);
  });
});
