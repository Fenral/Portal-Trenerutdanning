import { describe, expect, it } from "vitest";

import {
  MY_COURSES_PATH,
  buildMyCourses,
  osloIsoDate,
  studentHomeRedirect,
  type MyCoursesInput,
} from "@/features/courses/my-courses";
import { buildTeacherCourses } from "@/features/courses/teacher-courses";

const NOW = new Date("2026-03-01T10:00:00Z");

function input(overrides: Partial<MyCoursesInput> = {}): MyCoursesInput {
  return {
    enrollments: [],
    runs: [],
    templates: [
      { id: "t1", level: 1 },
      { id: "t2", level: 2 },
    ],
    progress: [],
    sessions: [],
    deadlines: [],
    certificates: [],
    ...overrides,
  };
}

const t1Run = {
  id: "run-1",
  title: "Trener 1 — Oslo vår 2026",
  templateId: "t1",
  locationName: "Oslo",
  startsOn: "2026-02-01",
  endsOn: "2026-11-01",
};

const t2Run = {
  id: "run-2",
  title: "Trener 2 — Bergen høst 2026",
  templateId: "t2",
  locationName: "Bergen",
  startsOn: "2026-02-01",
  endsOn: "2026-12-01",
};

describe("studentHomeRedirect", () => {
  it("lar studenten med nøyaktig ett aktivt kurs bli stående på hjem", () => {
    expect(studentHomeRedirect(1, "run-1")).toBeNull();
  });

  it("åpner Hjem for standardkurset når studenten har flere aktive kurs", () => {
    expect(studentHomeRedirect(3, "run-1")).toBe("/student?kurs=run-1");
  });

  it("åpner Hjem for det fullførte kurset når ingen kurs er aktive", () => {
    expect(studentHomeRedirect(0, "run-ferdig")).toBe(
      "/student?kurs=run-ferdig",
    );
  });

  it("sender studenten uten kurs til «Mine kurs», ikke til en blank side", () => {
    expect(studentHomeRedirect(0, null)).toBe(MY_COURSES_PATH);
  });

  it("peker aldri på /student uten kurs, så det ikke kan bli omdirigeringsløkke", () => {
    for (let count = 0; count <= 8; count += 1) {
      for (const id of ["run-1", null]) {
        const target = studentHomeRedirect(count, id);
        expect(target).not.toBe("/student");
        if (target !== null && target !== MY_COURSES_PATH) {
          expect(target).toMatch(/^\/student\?kurs=/);
        }
      }
    }
  });
});

describe("buildMyCourses", () => {
  it("viser kurstype, kursnavn, neste hendelse og progresjon per aktivt kurs", () => {
    const cards = buildMyCourses(
      input({
        enrollments: [
          { id: "e1", courseRunId: "run-1", status: "active" },
          { id: "e2", courseRunId: "run-2", status: "active" },
        ],
        runs: [t1Run, t2Run],
        progress: [
          {
            enrollmentId: "e1",
            percentage: 55,
            completedRequiredCount: 6,
            totalRequiredCount: 11,
          },
          {
            enrollmentId: "e2",
            percentage: 14,
            completedRequiredCount: 2,
            totalRequiredCount: 14,
          },
        ],
        sessions: [
          {
            courseRunId: "run-1",
            title: "Samling 3",
            startsAt: "2026-03-14T08:00:00Z",
            endsAt: "2026-03-14T15:00:00Z",
          },
        ],
        deadlines: [
          {
            courseRunId: "run-2",
            title: "Treningsplan del 1",
            deadline: "2026-03-06T21:59:00Z",
          },
        ],
      }),
      NOW,
    );

    expect(cards.map((card) => card.courseRunId)).toEqual(["run-2", "run-1"]);
    expect(cards[0]).toMatchObject({
      levelLabel: "Trener 2",
      title: "Trener 2 — Bergen høst 2026",
      href: "/student?kurs=run-2",
      status: "active",
    });
    expect(cards[0].nextEvent).toMatchObject({
      kind: "deadline",
      title: "Treningsplan del 1",
      isoDate: "2026-03-06",
      urgency: "soon",
    });
    expect(cards[0].progress).toEqual({
      percentage: 14,
      completedCount: 2,
      totalCount: 14,
    });
    expect(cards[1].nextEvent).toMatchObject({
      kind: "session",
      title: "Samling 3",
      urgency: "upcoming",
    });
    expect(cards[1].levelLabel).toBe("Trener 1");
  });

  it("hopper over samlinger som er ferdige, men beholder forfalt frist", () => {
    const cards = buildMyCourses(
      input({
        enrollments: [{ id: "e1", courseRunId: "run-1", status: "active" }],
        runs: [t1Run],
        sessions: [
          {
            courseRunId: "run-1",
            title: "Samling 1",
            startsAt: "2026-02-01T08:00:00Z",
            endsAt: "2026-02-01T15:00:00Z",
          },
        ],
        deadlines: [
          {
            courseRunId: "run-1",
            title: "Refleksjonsnotat",
            deadline: "2026-02-20T21:59:00Z",
          },
        ],
      }),
      NOW,
    );

    expect(cards[0].nextEvent).toMatchObject({
      kind: "deadline",
      title: "Refleksjonsnotat",
      urgency: "overdue",
    });
  });

  it("legger fullførte kurs under de aktive og tar med diplomet", () => {
    const cards = buildMyCourses(
      input({
        enrollments: [
          { id: "e-done", courseRunId: "run-1", status: "completed" },
          { id: "e-active", courseRunId: "run-2", status: "active" },
        ],
        runs: [t1Run, t2Run],
        certificates: [
          {
            enrollmentId: "e-done",
            certificateNumber: "T1-2025-0341",
            completedOn: "2025-06-14",
          },
        ],
      }),
      NOW,
    );

    expect(cards.map((card) => card.status)).toEqual(["active", "completed"]);
    expect(cards[1].nextEvent).toBeNull();
    expect(cards[1].diploma).toEqual({
      certificateNumber: "T1-2025-0341",
      completedOnLabel: "14. juni 2025",
      href: "/student/certificates",
    });
  });

  it("hopper over påmeldinger uten synlig kurskjøring i stedet for å krasje", () => {
    const cards = buildMyCourses(
      input({
        enrollments: [{ id: "e1", courseRunId: "borte", status: "active" }],
      }),
      NOW,
    );

    expect(cards).toEqual([]);
  });

  it("klamrer progresjon som mangler eller er utenfor 0–100", () => {
    const cards = buildMyCourses(
      input({
        enrollments: [{ id: "e1", courseRunId: "run-1", status: "active" }],
        runs: [t1Run],
        progress: [
          {
            enrollmentId: "e1",
            percentage: Number.NaN,
            completedRequiredCount: 0,
            totalRequiredCount: 0,
          },
        ],
      }),
      NOW,
    );

    expect(cards[0].progress.percentage).toBe(0);
  });
});

describe("buildTeacherCourses", () => {
  it("merker kjøringen lærerflatene viser, og tar med neste samling", () => {
    const cards = buildTeacherCourses(
      {
        runs: [t1Run, t2Run],
        templates: [
          { id: "t1", level: 1 },
          { id: "t2", level: 2 },
        ],
        sessions: [
          {
            courseRunId: "run-2",
            title: "Samling 1",
            startsAt: "2026-04-11T07:00:00Z",
            endsAt: "2026-04-11T14:00:00Z",
          },
          {
            courseRunId: "run-2",
            title: "Samling 0 (over)",
            startsAt: "2026-01-11T07:00:00Z",
            endsAt: "2026-01-11T14:00:00Z",
          },
        ],
        selectedRunId: "run-2",
      },
      NOW,
    );

    expect(cards.map((card) => card.selected)).toEqual([false, true]);
    expect(cards[0]).toMatchObject({
      levelLabel: "Trener 1",
      nextEvent: null,
    });
    expect(cards[1].nextEvent).toMatchObject({
      kind: "session",
      title: "Samling 1",
    });
  });

  it("markerer ingen kjøring som valgt når valget ikke finnes", () => {
    const cards = buildTeacherCourses(
      {
        runs: [t1Run],
        templates: [{ id: "t1", level: 1 }],
        sessions: [],
        selectedRunId: "en-kjoring-laereren-ikke-har",
      },
      NOW,
    );

    expect(cards[0].selected).toBe(false);
  });
});

describe("osloIsoDate", () => {
  it("bruker norsk kalenderdato, ikke UTC-dato, rundt midnatt", () => {
    expect(osloIsoDate(new Date("2026-03-14T23:30:00Z"))).toBe("2026-03-15");
  });
});
