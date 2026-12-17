import { describe, expect, it } from "vitest";

import {
  buildNextSession,
  buildStats,
  buildUrgent,
} from "@/features/home/student-dashboard";
import type { CourseSessionInfo } from "@/features/learning/course-timeline-data";
import type {
  StudyTrackView,
  TrackFlag,
} from "@/features/learning/study-track";
import type { StudentLearningPathView } from "@/features/learning/student-learning-data";

const now = new Date("2026-12-17T21:00:00Z");

function flag(
  id: string,
  dateIso: string | null,
  state: TrackFlag["state"],
): TrackFlag {
  return {
    id,
    kind: "deadline",
    title: `Krav ${id}`,
    detail: null,
    dateLabel: "x",
    dateIso,
    href: `/student/assignments/${id}`,
    state,
    afterNodeIndex: 0,
    position: 0.5,
    lane: 0,
  };
}

function track(flags: TrackFlag[]): StudyTrackView {
  return {
    nodes: [],
    flags,
    undated: [],
    nowIndex: 0,
    todayLabel: "",
    nextLabel: null,
  };
}

const learningPath = {
  id: "lp",
  courseRunId: "run-1",
  courseTitle: "Trener 2 · 2026",
  startYear: 2026,
  title: "Løp",
  enrollmentId: "e1",
  percentage: 10,
  completedRequiredCount: 1,
  totalRequiredCount: 13,
  modules: [
    {
      id: "m1",
      title: "Golfteknikk",
      description: null,
      sortOrder: 1,
      beforeSessionNumber: 2,
      completedCount: 1,
      totalCount: 2,
      activities: [],
    },
    {
      id: "m2",
      title: "Banen",
      description: null,
      sortOrder: 2,
      beforeSessionNumber: 3,
      completedCount: 0,
      totalCount: 1,
      activities: [],
    },
  ],
  activities: [],
  nextActivity: null,
} as unknown as StudentLearningPathView;

describe("buildUrgent", () => {
  it("tar med utløpte og frister innen 14 dager, utløpte først", () => {
    const items = buildUrgent(
      track([
        flag("snart", "2026-12-20T10:00:00Z", "upcoming"),
        flag("utlopt", "2026-06-15T10:00:00Z", "overdue"),
        flag("langt", "2027-03-01T10:00:00Z", "upcoming"),
        flag("levert", "2026-12-19T10:00:00Z", "pending_review"),
        flag("ferdig", "2026-12-18T10:00:00Z", "done"),
      ]),
      now,
    );
    expect(items.map((item) => item.id)).toEqual(["utlopt", "snart"]);
    expect(items[0].overdue).toBe(true);
    expect(items[1].daysLeft).toBe(3);
  });

  it("regner kalenderdager i norsk tid", () => {
    const [item] = buildUrgent(
      track([flag("imorgen", "2026-12-18T08:00:00Z", "upcoming")]),
      now,
    );
    expect(item.daysLeft).toBe(1);
  });
});

describe("buildNextSession", () => {
  const sessions: CourseSessionInfo[] = [
    {
      id: "s1",
      title: "Samling 1",
      dateLabel: "",
      scheduleLabel: "20. mars",
      startsAt: "2026-03-20T08:00:00Z",
      locationText: "Elverum",
      isYouthDrive: false,
    },
    {
      id: "yd",
      title: "Ungdomskjøring",
      dateLabel: "",
      scheduleLabel: "",
      startsAt: "2027-01-02T08:00:00Z",
      locationText: null,
      isYouthDrive: true,
    },
    {
      id: "s2",
      title: "Samling 2",
      dateLabel: "",
      scheduleLabel: "10. jan.",
      startsAt: "2027-01-10T08:00:00Z",
      locationText: "Elverum GK",
      isYouthDrive: false,
    },
  ];

  it("finner neste ordinære samling og temaene som skal leses før", () => {
    const next = buildNextSession(learningPath, sessions, now);
    expect(next?.number).toBe(2);
    expect(next?.title).toBe("Samling 2");
    expect(next?.themes).toEqual([
      {
        id: "m1",
        title: "Golfteknikk",
        done: false,
        href: "/student/courses/run-1/temaer/m1",
      },
    ]);
    expect(next?.href).toBe("/student/sessions?kurs=run-1#session-s2");
  });

  it("gir null når alle samlingene er passert", () => {
    expect(
      buildNextSession(learningPath, sessions.slice(0, 1), now),
    ).toBeNull();
  });
});

describe("buildStats", () => {
  it("teller steg og lar praksis være null uten timekrav", () => {
    const stats = buildStats(learningPath);
    expect(stats.steps).toEqual({ done: 1, total: 13 });
    expect(stats.practice).toBeNull();
  });
});
