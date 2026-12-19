import { describe, expect, it } from "vitest";

import type { CourseSessionInfo } from "@/features/learning/course-timeline-data";
import {
  sessionDateTile,
  sessionNumbers,
  sessionPageHref,
  sessionTimings,
} from "@/features/learning/session-pages";
import {
  groupProgramByDay,
  parseProgramItemInput,
  sessionDays,
  withProgramLinks,
  type SessionProgramItem,
} from "@/features/learning/session-program";

function session(
  id: string,
  startsAt: string,
  endsAt: string,
  isYouthDrive = false,
): CourseSessionInfo {
  return {
    id,
    title: id,
    dateLabel: "",
    scheduleLabel: "",
    startsAt,
    endsAt,
    locationText: null,
    isYouthDrive,
  };
}

const sessions = [
  session("s1", "2026-04-24T07:00:00Z", "2026-04-26T14:00:00Z"),
  session("u", "2026-07-01T07:00:00Z", "2026-07-03T14:00:00Z", true),
  session("s2", "2026-09-12T07:00:00Z", "2026-09-13T14:00:00Z"),
];

describe("session pages", () => {
  it("links a session page with the course scope", () => {
    expect(sessionPageHref("s1", "run-1")).toBe(
      "/student/sessions/s1?kurs=run-1",
    );
    expect(sessionPageHref("s1")).toBe("/student/sessions/s1");
  });

  it("numbers sessions like the session route, skipping youth drives", () => {
    const numbers = sessionNumbers(sessions);
    expect(numbers.get("s1")).toBe(1);
    expect(numbers.get("u")).toBeUndefined();
    expect(numbers.get("s2")).toBe(2);
  });

  it("marks only the first upcoming session as next", () => {
    const timings = sessionTimings(sessions, new Date("2026-06-19T10:00:00Z"));
    expect(timings.get("s1")?.timing).toBe("past");
    expect(timings.get("u")).toEqual({ timing: "next", label: "Om 12 dager" });
    expect(timings.get("s2")?.timing).toBe("upcoming");
  });

  it("treats a running session as ongoing", () => {
    const timings = sessionTimings(sessions, new Date("2026-04-25T10:00:00Z"));
    expect(timings.get("s1")?.timing).toBe("ongoing");
    expect(timings.get("u")?.timing).toBe("upcoming");
  });

  it("builds a date tile in Oslo time", () => {
    expect(sessionDateTile(sessions[0])).toEqual({
      days: "24–26",
      month: "apr",
    });
  });
});

describe("session program", () => {
  const item = (
    id: string,
    day: string,
    startTime: string,
    extra: Partial<SessionProgramItem> = {},
  ): SessionProgramItem => ({
    id,
    sessionId: "s1",
    day,
    startTime,
    endTime: null,
    title: id,
    note: null,
    linkUrl: null,
    resourceItemId: null,
    ...extra,
  });

  it("groups the program by day in time order", () => {
    const days = groupProgramByDay([
      item("b", "2026-04-24", "13:00"),
      item("c", "2026-04-25", "09:00"),
      item("a", "2026-04-24", "09:00"),
    ]);
    expect(days.map((day) => day.label)).toEqual([
      "Fredag 24. april",
      "Lørdag 25. april",
    ]);
    expect(days[0].items.map((entry) => entry.id)).toEqual(["a", "b"]);
  });

  it("links web pages and files, but not files the reader cannot see", () => {
    const linked = withProgramLinks(
      [
        item("web", "2026-04-24", "09:00", {
          linkUrl: "https://trenerloypa.vercel.app/",
        }),
        item("pdf", "2026-04-24", "10:00", { resourceItemId: "r1" }),
        item("hidden", "2026-04-24", "11:00", { resourceItemId: "r2" }),
      ],
      [{ id: "r1", assetId: "asset-1", mimeType: "application/pdf" }],
    );
    expect(linked[0].link).toEqual({
      href: "https://trenerloypa.vercel.app/",
      external: true,
      label: "Åpne",
    });
    expect(linked[1].link?.href).toBe("/resources/asset-1");
    expect(linked[2].link).toBeNull();
  });

  it("lists the Oslo days a session spans", () => {
    expect(sessionDays("2026-04-24T07:00:00Z", "2026-04-26T14:00:00Z")).toEqual(
      ["2026-04-24", "2026-04-25", "2026-04-26"],
    );
  });

  it("validates a program item and adds https to bare addresses", () => {
    const days = ["2026-04-24"];
    expect(
      parseProgramItemInput(
        {
          day: "2026-04-24",
          startTime: "09:00",
          endTime: "10:30",
          title: " Teknikk ",
          linkUrl: "trenerloypa.vercel.app/trener-1",
        },
        days,
      ),
    ).toMatchObject({
      title: "Teknikk",
      end_time: "10:30",
      link_url: "https://trenerloypa.vercel.app/trener-1",
    });
    expect(
      parseProgramItemInput(
        { day: "2026-04-24", startTime: "10:00", endTime: "09:00", title: "x" },
        days,
      ),
    ).toBeNull();
    expect(
      parseProgramItemInput(
        { day: "2026-05-01", startTime: "10:00", title: "x" },
        days,
      ),
    ).toBeNull();
    expect(
      parseProgramItemInput(
        {
          day: "2026-04-24",
          startTime: "10:00",
          title: "x",
          linkUrl: "http://usikker.no",
        },
        days,
      ),
    ).toBeNull();
  });
});
