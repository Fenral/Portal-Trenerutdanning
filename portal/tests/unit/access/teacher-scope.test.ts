import { describe, expect, it } from "vitest";

import {
  defaultTeacherRunId,
  resolveTeacherRunId,
  switchTeacherCourseHref,
  teacherScopeTarget,
  withTeacherScope,
} from "@/features/access/teacher-scope";

describe("withTeacherScope", () => {
  it("legger på ?kurs= og beholder parametre og anker", () => {
    expect(withTeacherScope("/teacher/practice", "r1")).toBe(
      "/teacher/practice?kurs=r1",
    );
    expect(withTeacherScope("/teacher/participants?krav=a1#rad", "r1")).toBe(
      "/teacher/participants?krav=a1&kurs=r1#rad",
    );
  });

  it("erstatter et kurs som står der fra før, og lar lenken være uten kurs", () => {
    expect(withTeacherScope("/teacher?kurs=gammel", "ny")).toBe(
      "/teacher?kurs=ny",
    );
    expect(withTeacherScope("/teacher", null)).toBe("/teacher");
  });
});

describe("switchTeacherCourseHref", () => {
  it("bevarer seksjonen, men går fra detaljside til oversikten", () => {
    expect(switchTeacherCourseHref("/teacher/attendance", "r2")).toBe(
      "/teacher/attendance?kurs=r2",
    );
    expect(switchTeacherCourseHref("/teacher/sessions/abc", "r2")).toBe(
      "/teacher/sessions?kurs=r2",
    );
    // «/teacher/courses» er ikke «/teacher/course».
    expect(switchTeacherCourseHref("/teacher/courses", "r2")).toBe(
      "/teacher/courses?kurs=r2",
    );
    expect(switchTeacherCourseHref("/teacher/assignments/x", "r2")).toBe(
      "/teacher?kurs=r2",
    );
  });
});

describe("teacherScopeTarget", () => {
  it("bytter ut kurset og beholder øvrige parametre", () => {
    expect(
      teacherScopeTarget(
        "/teacher/attendance",
        { kurs: "feil", samling: "s1", notice: "attendance-saved" },
        "r1",
      ),
    ).toBe("/teacher/attendance?samling=s1&notice=attendance-saved&kurs=r1");
  });
});

describe("defaultTeacherRunId", () => {
  const runs = [
    { id: "ny", startsOn: "2027-01-22", endsOn: "2027-06-11" },
    { id: "gammel", startsOn: "2026-03-20", endsOn: "2026-12-31" },
  ];
  const now = new Date("2026-12-19T12:00:00Z");

  it("velger kurset med nærmeste samling som pågår eller kommer", () => {
    expect(
      defaultTeacherRunId(
        runs,
        [
          {
            courseRunId: "ny",
            startsAt: "2027-01-22T12:00:00Z",
            endsAt: "2027-01-22T17:00:00Z",
          },
          {
            courseRunId: "gammel",
            startsAt: "2026-12-19T08:00:00Z",
            endsAt: "2026-12-20T15:00:00Z",
          },
        ],
        now,
      ),
    ).toBe("gammel");
  });

  it("hopper over passerte samlinger og kurs læreren ikke har", () => {
    expect(
      defaultTeacherRunId(
        runs,
        [
          {
            courseRunId: "gammel",
            startsAt: "2026-09-18T07:00:00Z",
            endsAt: "2026-09-18T14:00:00Z",
          },
          {
            courseRunId: "annen",
            startsAt: "2026-12-20T07:00:00Z",
            endsAt: "2026-12-20T14:00:00Z",
          },
          {
            courseRunId: "ny",
            startsAt: "2027-01-22T12:00:00Z",
            endsAt: "2027-01-22T17:00:00Z",
          },
        ],
        now,
      ),
    ).toBe("ny");
  });

  it("uten kommende samlinger: et kurs som fortsatt pågår, ellers det første", () => {
    expect(defaultTeacherRunId(runs, [], now)).toBe("ny");
    expect(
      defaultTeacherRunId(
        [
          { id: "a", startsOn: "2025-01-01", endsOn: "2025-12-01" },
          { id: "b", startsOn: "2024-01-01", endsOn: "2024-12-01" },
        ],
        [],
        now,
      ),
    ).toBe("a");
    expect(defaultTeacherRunId([], [], now)).toBeNull();
  });
});

describe("resolveTeacherRunId", () => {
  const runs = [{ id: "r1" }, { id: "r2" }];

  it("bruker ?kurs= bare når læreren har kurset", () => {
    expect(resolveTeacherRunId(runs, "r2", "r1")).toBe("r2");
    expect(resolveTeacherRunId(runs, "fremmed", "r1")).toBe("r1");
    expect(resolveTeacherRunId(runs, null, "r1")).toBe("r1");
  });
});
