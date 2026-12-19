import { describe, expect, it } from "vitest";

import {
  attendanceRequirementStatus,
  buildStudentAttendance,
  studentAttendancePercentage,
} from "@/features/attendance/student-overview";

const sessions = [
  { id: "s1", title: "Samling 1", dateLabel: "søn 20. sep." },
  { id: "s2", title: "Samling 2", dateLabel: "søn 18. okt." },
] as const;

describe("studentens oppmøteoversikt", () => {
  it("merker hver samling som ført møtt, fraværende eller ikke ført", () => {
    const overview = buildStudentAttendance(sessions, [
      {
        sessionId: "s1",
        plannedMinutes: 420,
        presentMinutes: 420,
        absenceNote: null,
      },
    ]);

    expect(overview.sessions.map((row) => row.cell.label)).toEqual([
      "Til stede",
      "Ikke registrert ennå",
    ]);
    expect(overview.sessions[0].title).toBe("Samling 1");
    expect(overview.total.recordedCount).toBe(1);
    expect(overview.total.sessionCount).toBe(2);
  });

  it("beholder fraværsmerknaden på samlingen den gjelder", () => {
    const overview = buildStudentAttendance(sessions, [
      {
        sessionId: "s2",
        plannedMinutes: 420,
        presentMinutes: 0,
        absenceNote: "Sykdom, meldt fra på forhånd",
      },
    ]);

    expect(overview.sessions[1].cell.label).toBe("Fraværende");
    expect(overview.sessions[1].absenceNote).toBe(
      "Sykdom, meldt fra på forhånd",
    );
  });

  it("bruker råforholdet, ikke avrundet prosent, mot 80 %-kravet", () => {
    // 796/1000 = 79,6 %. Databaseporten (private.try_complete_enrollment:
    // attendance_ratio >= 0.8) sier NEI — og tallet på flaten må si det samme.
    // Derfor rundes visningen NED: «79 %» ved siden av «Under kravet på 80 %»
    // er lesbart, «80 %» ved siden av det samme avslaget er ikke det.
    const overview = buildStudentAttendance(sessions, [
      {
        sessionId: "s1",
        plannedMinutes: 500,
        presentMinutes: 398,
        absenceNote: null,
      },
      {
        sessionId: "s2",
        plannedMinutes: 500,
        presentMinutes: 398,
        absenceNote: null,
      },
    ]);

    expect(overview.total.percentage).toBe(79);
    expect(overview.total.meetsRequirement).toBe(false);
    expect(attendanceRequirementStatus(overview.total)).toEqual({
      label: "Under kravet på 80 %",
      tone: "error",
    });
  });

  it("sier kravet er oppfylt først når alle samlinger er ført", () => {
    const complete = buildStudentAttendance(sessions, [
      {
        sessionId: "s1",
        plannedMinutes: 500,
        presentMinutes: 400,
        absenceNote: null,
      },
      {
        sessionId: "s2",
        plannedMinutes: 500,
        presentMinutes: 400,
        absenceNote: null,
      },
    ]);
    expect(complete.total.meetsRequirement).toBe(true);
    expect(attendanceRequirementStatus(complete.total)).toEqual({
      label: "Kravet er oppfylt",
      tone: "success",
    });

    const partial = buildStudentAttendance(sessions, [
      {
        sessionId: "s1",
        plannedMinutes: 420,
        presentMinutes: 420,
        absenceNote: null,
      },
    ]);
    expect(partial.total.meetsRequirement).toBe(false);
    expect(attendanceRequirementStatus(partial.total)).toEqual({
      label: "1 av 2 samlinger er registrert",
      tone: "info",
    });
  });

  it("sier ingenting er ført når læreren ikke har ført noe", () => {
    const overview = buildStudentAttendance(sessions, []);
    expect(attendanceRequirementStatus(overview.total)).toEqual({
      label: "Oppmøte ikke registrert ennå",
      tone: "neutral",
    });
  });
});

describe("studentAttendancePercentage", () => {
  it("teller ikke uregistrerte samlinger som 0 %", () => {
    const none = buildStudentAttendance(sessions, []);
    expect(studentAttendancePercentage(none.total)).toBeNull();

    const one = buildStudentAttendance(sessions, [
      {
        sessionId: "s1",
        plannedMinutes: 420,
        presentMinutes: 420,
        absenceNote: null,
      },
    ]);
    // Bare den registrerte samlingen regnes med.
    expect(studentAttendancePercentage(one.total)).toBe(100);
  });
});
