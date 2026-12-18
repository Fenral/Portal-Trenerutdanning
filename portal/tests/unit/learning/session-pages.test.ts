import { describe, expect, it } from "vitest";

import type { CourseSessionInfo } from "@/features/learning/course-timeline-data";
import {
  isPresentation,
  sessionDateTile,
  sessionNumbers,
  sessionPageHref,
  sessionTimings,
} from "@/features/learning/session-pages";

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

  it("recognises presentations by type or title", () => {
    expect(
      isPresentation({
        title: "Lysark",
        mimeType:
          "application/vnd.openxmlformats-officedocument.presentationml.presentation",
      }),
    ).toBe(true);
    expect(
      isPresentation({
        title: "Presentasjon samling 1",
        mimeType: "application/pdf",
      }),
    ).toBe(true);
    expect(
      isPresentation({
        title: "Observasjonsskjema",
        mimeType: "application/pdf",
      }),
    ).toBe(false);
  });
});
