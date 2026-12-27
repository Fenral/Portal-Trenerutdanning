import { describe, expect, it } from "vitest";

import {
  attendanceReturnPath,
  chooseAttendanceStatus,
  defaultAttendanceSessionId,
  initialAttendanceDraft,
  isAttendanceDraftDirty,
  parseAttendanceBatch,
  setAbsenceHours,
  withNotice,
} from "@/features/attendance/batch";

const enrollmentA = "11111111-1111-4111-8111-111111111111";
const enrollmentB = "22222222-2222-4222-8222-222222222222";
const session = "33333333-3333-4333-8333-333333333333";

function form(fields: ReadonlyArray<[string, string]>) {
  const data = new FormData();
  for (const [name, value] of fields) data.append(name, value);
  return data;
}

function row(key: string, enrollmentId: string, extra: [string, string][]) {
  return [
    ["rows", key],
    [`enrollmentId.${key}`, enrollmentId],
    [`sessionId.${key}`, session],
    [`plannedMinutes.${key}`, "420"],
    ...extra.map(([name, value]) => [`${name}.${key}`, value]),
  ] as [string, string][];
}

describe("parseAttendanceBatch", () => {
  it("tolker flere rader: til stede, fravær i timer og eksakte minutter", () => {
    const parsed = parseAttendanceBatch(
      form([
        ...row("a", enrollmentA, [
          ["absenceHours", "2"],
          ["absenceNote", "09–10, 10–11"],
        ]),
        ...row("b", enrollmentB, [
          ["absenceHours", "0"],
          ["absenceNote", "skal bort"],
        ]),
      ]),
    );
    expect(parsed).toEqual({
      ok: true,
      entries: [
        {
          enrollmentId: enrollmentA,
          sessionId: session,
          plannedMinutes: 420,
          presentMinutes: 300,
          absenceNote: "09–10, 10–11",
          caughtUpAt: null,
        },
        // Notat uten fravær lagres ikke.
        {
          enrollmentId: enrollmentB,
          sessionId: session,
          plannedMinutes: 420,
          presentMinutes: 420,
          absenceNote: null,
          caughtUpAt: null,
        },
      ],
    });

    const exact = parseAttendanceBatch(
      form(
        row("a", enrollmentA, [
          ["absenceHours", "4"],
          ["presentMinutes", "210"],
        ]),
      ),
    );
    expect(exact.ok && exact.entries[0].presentMinutes).toBe(210);
  });

  it("teller en samling tatt igjen på et annet kurs som fullt oppmøte", () => {
    const parsed = parseAttendanceBatch(
      form(
        row("a", enrollmentA, [
          ["absenceHours", "0"],
          ["caughtUp", "true"],
          ["caughtUpAt", "Trener 1 · Oslo GK"],
        ]),
      ),
    );
    expect(parsed.ok && parsed.entries[0]).toMatchObject({
      presentMinutes: 420,
      absenceNote: null,
      caughtUpAt: "Trener 1 · Oslo GK",
    });
    expect(
      parseAttendanceBatch(form(row("a", enrollmentA, [["caughtUp", "true"]])))
        .ok,
    ).toBe(false);
  });

  it("avviser tomme skjema, ugyldige timer, dubletter og fremmede id-er", () => {
    expect(parseAttendanceBatch(form([])).ok).toBe(false);
    expect(
      parseAttendanceBatch(form(row("a", enrollmentA, [["absenceHours", "8"]])))
        .ok,
    ).toBe(false);
    expect(
      parseAttendanceBatch(
        form(row("a", enrollmentA, [["absenceHours", "1.5"]])),
      ).ok,
    ).toBe(false);
    expect(
      parseAttendanceBatch(form(row("a", "ikke-uuid", [["absenceHours", "0"]])))
        .ok,
    ).toBe(false);
    expect(
      parseAttendanceBatch(
        form([
          ...row("a", enrollmentA, [["absenceHours", "0"]]),
          ...row("b", enrollmentA, [["absenceHours", "1"]]),
        ]),
      ).ok,
    ).toBe(false);
    expect(
      parseAttendanceBatch(
        form(row("a", enrollmentA, [["absenceNote", "x".repeat(201)]])),
      ).ok,
    ).toBe(false);
  });
});

describe("hvilken samling Oppmøte-siden åpner", () => {
  const now = new Date("2026-12-19T12:00:00Z");

  it("åpner samlingen som pågår eller sist startet, ellers den første kommende", () => {
    const sessions = [
      { id: "s1", startsAt: "2026-02-15T08:00:00Z" },
      { id: "s4", startsAt: "2026-09-20T07:00:00Z" },
      { id: "s5", startsAt: "2027-02-07T08:00:00Z" },
    ];
    expect(defaultAttendanceSessionId(sessions, now)).toBe("s4");
    expect(defaultAttendanceSessionId(sessions.slice(2), now)).toBe("s5");
    expect(defaultAttendanceSessionId([], now)).toBeNull();
  });
});

describe("returadresse", () => {
  it("godtar kjente lærersider med ?kurs= og ?samling=, ellers reserven", () => {
    expect(
      attendanceReturnPath(
        `/teacher/attendance?kurs=${enrollmentA}&samling=${session}&x=1`,
        "/fallback",
      ),
    ).toBe(`/teacher/attendance?kurs=${enrollmentA}&samling=${session}`);
    expect(attendanceReturnPath(`/teacher/sessions/${session}`, "/f")).toBe(
      `/teacher/sessions/${session}`,
    );
    expect(attendanceReturnPath("https://evil.example", "/f")).toBe("/f");
    expect(attendanceReturnPath("/teacher/attendance?kurs=../x", "/f")).toBe(
      "/teacher/attendance",
    );
    expect(withNotice("/teacher/attendance", "ok")).toBe(
      "/teacher/attendance?notice=ok",
    );
    expect(withNotice("/teacher/attendance?kurs=a", "ok")).toBe(
      "/teacher/attendance?kurs=a&notice=ok",
    );
  });
});

describe("radutkast", () => {
  it("starter fra lagret oppmøte og lagres bare når noe er endret", () => {
    const unrecorded = initialAttendanceDraft({
      recorded: false,
      plannedMinutes: 420,
      presentMinutes: 420,
    });
    expect(unrecorded.status).toBe("unset");
    expect(isAttendanceDraftDirty(unrecorded)).toBe(false);

    const partial = initialAttendanceDraft({
      recorded: true,
      plannedMinutes: 420,
      presentMinutes: 180,
    });
    expect(partial).toMatchObject({ status: "absent", absenceHours: 4 });
    expect(isAttendanceDraftDirty(partial)).toBe(false);
  });

  it("«Fravær» starter på hele samlingen, timene klemmes til samlingens lengde", () => {
    const draft = initialAttendanceDraft({
      recorded: false,
      plannedMinutes: 420,
      presentMinutes: 420,
    });
    const absent = chooseAttendanceStatus(draft, "absent", 7);
    expect(absent).toMatchObject({ status: "absent", absenceHours: 7 });
    expect(isAttendanceDraftDirty(absent)).toBe(true);
    expect(setAbsenceHours(absent, 12, 7).absenceHours).toBe(7);
    expect(setAbsenceHours(absent, -1, 7).absenceHours).toBe(0);
    expect(chooseAttendanceStatus(absent, "present", 7).absenceHours).toBe(0);
  });
});
