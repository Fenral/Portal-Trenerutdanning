import { describe, expect, it } from "vitest";

import { parseDemoPhase, phaseForAlias } from "@/features/demo/phase";
import { buildBeforeStart } from "@/features/home/student-dashboard";
import type { CourseSessionInfo } from "@/features/learning/course-timeline-data";
import { daysUntilStart } from "@/features/teacher-dashboard/before-start";

function session(
  id: string,
  startsAt: string,
  isYouthDrive = false,
): CourseSessionInfo {
  return {
    id,
    title: `Samling ${id}`,
    dateLabel: "",
    scheduleLabel: "",
    startsAt,
    locationText: null,
    isYouthDrive,
  };
}

describe("demotidspunkt", () => {
  it("gir «før start» bare for før-brukerne", () => {
    expect(phaseForAlias("student-for")).toBe("before");
    expect(phaseForAlias("teacher-for")).toBe("before");
    expect(phaseForAlias("student-ferdig")).toBe("completed");
    expect(phaseForAlias("teacher-ferdig")).toBe("completed");
    expect(phaseForAlias("student-selma")).toBe("during");
    expect(phaseForAlias(null)).toBe("during");
  });

  it("leser cookien forsiktig", () => {
    expect(parseDemoPhase("before")).toBe("before");
    expect(parseDemoPhase("completed")).toBe("completed");
    expect(parseDemoPhase("tull")).toBe("during");
    expect(parseDemoPhase(undefined)).toBe("during");
  });
});

describe("buildBeforeStart", () => {
  const now = new Date("2026-12-20T09:00:00Z");

  it("teller ned til første samling når kurset ikke har startet", () => {
    const view = buildBeforeStart(
      [
        session("2", "2027-03-12T08:00:00Z"),
        session("1", "2027-02-14T08:00:00Z"),
      ],
      now,
    );
    expect(view?.daysUntil).toBe(56);
    expect(view?.sessionTitle).toBe("Samling 1");
    expect(view?.dateLabel).toBe("søndag 14. februar 2027");
  });

  it("er null når første samling har vært", () => {
    expect(
      buildBeforeStart(
        [
          session("1", "2026-02-15T08:00:00Z"),
          session("2", "2027-02-07T08:00:00Z"),
        ],
        now,
      ),
    ).toBeNull();
  });

  it("ser bort fra ungdomskjøringer og kurs uten samlinger", () => {
    expect(buildBeforeStart([], now)).toBeNull();
    expect(
      buildBeforeStart(
        [
          session("u", "2026-11-01T08:00:00Z", true),
          session("1", "2027-02-14T08:00:00Z"),
        ],
        now,
      )?.daysUntil,
    ).toBe(56);
  });
});

describe("daysUntilStart", () => {
  it("regner hele dager i norsk tid", () => {
    expect(daysUntilStart("2027-02-14", new Date("2026-12-20T23:30:00Z"))).toBe(
      55,
    );
    expect(daysUntilStart("2026-12-20", new Date("2026-12-20T09:00:00Z"))).toBe(
      0,
    );
  });
});
