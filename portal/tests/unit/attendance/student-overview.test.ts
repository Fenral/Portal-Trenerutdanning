import { describe, expect, it } from "vitest";

import {
  buildStudentAttendance as build,
  studentAttendanceSummary,
} from "@/features/attendance/student-overview";

const sessions = [
  {
    id: "s1",
    title: "Samling 1",
    dateLabel: "søn 20. sep.",
    endsAt: "2026-09-20T14:00:00Z",
  },
  {
    id: "s2",
    title: "Samling 2",
    dateLabel: "søn 18. okt.",
    endsAt: "2026-10-18T14:00:00Z",
  },
] as const;

const BEFORE = new Date("2026-09-20T13:59:00Z");
const BETWEEN = new Date("2026-09-20T14:00:00Z");
const AFTER = new Date("2026-11-01T12:00:00Z");

const buildStudentAttendance = (
  input: Parameters<typeof build>[0],
  records: Parameters<typeof build>[1],
  now = AFTER,
) => build(input, records, now);

const record = (sessionId: string, presentMinutes: number) => ({
  sessionId,
  plannedMinutes: 420,
  presentMinutes,
  absenceNote: null,
});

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
    expect(studentAttendanceSummary(overview).status).toEqual({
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
    expect(studentAttendanceSummary(complete).status).toEqual({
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
  });
});

describe("oppmøtet så langt", () => {
  it("teller alt som er ført, som hos kurslæreren", () => {
    // Samling 2 er ført på forhånd, men har ikke vært ennå. Den teller
    // likevel, slik at deltakeren ser samme prosent som kurslæreren.
    const three = [
      ...sessions,
      {
        id: "s3",
        title: "Samling 3",
        dateLabel: "søn 7. feb.",
        endsAt: "2027-02-07T15:00:00Z",
      },
    ];
    const records = [record("s1", 420), record("s2", 0)];

    expect(
      studentAttendanceSummary(buildStudentAttendance(three, records, BETWEEN)),
    ).toEqual({
      percentage: 50,
      basis: "Etter 2 av 3 samlinger",
      status: { label: "Under kravet så langt", tone: "warning" },
    });
    expect(
      studentAttendanceSummary(buildStudentAttendance(three, records, AFTER)),
    ).toEqual({
      percentage: 50,
      basis: "Etter 2 av 3 samlinger",
      status: { label: "Under kravet så langt", tone: "warning" },
    });
  });

  it("viser ingen prosent før første samling er ferdig", () => {
    const overview = buildStudentAttendance(sessions, [], BEFORE);
    expect(studentAttendanceSummary(overview)).toEqual({
      percentage: null,
      basis: "Ingen samlinger har vært ennå",
      status: null,
    });
  });

  it("teller ikke en samling som ikke er ført som fravær, men nevner den", () => {
    const none = buildStudentAttendance(sessions, []);
    expect(studentAttendanceSummary(none)).toEqual({
      percentage: null,
      basis: "Etter 2 av 2 samlinger",
      status: { label: "Ikke registrert ennå", tone: "neutral" },
    });

    const one = buildStudentAttendance(sessions, [record("s1", 420)]);
    expect(studentAttendanceSummary(one)).toEqual({
      percentage: 100,
      basis: "Etter 1 av 2 samlinger, 1 ikke registrert ennå",
      status: { label: "Over kravet så langt", tone: "success" },
    });
  });
});
