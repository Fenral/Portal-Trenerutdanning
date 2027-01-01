import { describe, expect, it } from "vitest";

import { buildRequirementProgress } from "@/features/courses/requirement-progress";
import type { MatrixCourse } from "@/features/reporting/completion-matrix";

const course = (
  overrides: Partial<MatrixCourse["participants"][number]> = {},
): MatrixCourse => ({
  courseRunId: "kurs",
  activities: [
    { id: "g1", title: "Grep", type: "quiz", moduleTitle: "Golfteknikk" },
    { id: "g2", title: "Sving", type: "quiz", moduleTitle: "Golfteknikk" },
    { id: "m1", title: "Mat", type: "lesson", moduleTitle: "Ernæring" },
    { id: "p", title: "Praksis", type: "practice", moduleTitle: "Klubb" },
    { id: "e1", title: "DAT", type: "assignment", moduleTitle: "Eksamen" },
    { id: "e2", title: "Årsplan", type: "assignment", moduleTitle: "Eksamen" },
  ],
  participants: [
    {
      enrollmentId: "a",
      name: "Deltaker",
      email: "deltaker@example.no",
      club: null,
      complete: false,
      attendanceMet: false,
      attendancePercentage: 50,
      completed: ["g1", "e1"],
      ...overrides,
    },
  ],
});

const sessions = [
  { id: "s1", title: "Samling 1" },
  { id: "s2", title: "Samling 2" },
  { id: "s3", title: "Samling 3" },
];

function build(
  matrixCourse = course(),
  input: Partial<Parameters<typeof buildRequirementProgress>[0]> = {},
) {
  return buildRequirementProgress({
    course: matrixCourse,
    sessions,
    attendance: [
      {
        enrollmentId: "a",
        sessionId: "s1",
        plannedMinutes: 60,
        presentMinutes: 60,
      },
      {
        enrollmentId: "a",
        sessionId: "s2",
        plannedMinutes: 60,
        presentMinutes: 0,
      },
    ],
    practiceMinutes: new Map([["a", 20 * 60]]),
    requiredPracticeMinutes: 45 * 60,
    ...input,
  });
}

describe("buildRequirementProgress", () => {
  it("skiller ført fravær fra en samling som gjenstår", () => {
    const cell = build().rows.get("a")?.cells.get("attendance");
    expect(cell?.value).toBe("50 %");
    expect(cell?.parts.map(({ fill, missed }) => [fill, missed])).toEqual([
      [1, false],
      [0, true],
      [0, false],
    ]);
  });

  it("viser «Ikke ført», ikke 0 %, før noe oppmøte er ført", () => {
    const cell = build(course({ attendancePercentage: 0 }), {
      attendance: [],
    })
      .rows.get("a")
      ?.cells.get("attendance");
    expect(cell?.value).toBe("Ikke ført");
  });

  it("samler pensum per tema og viser antallet", () => {
    const cell = build().rows.get("a")?.cells.get("pensum");
    expect(cell?.value).toBe("1 av 3");
    expect(cell?.parts).toEqual([
      { title: "Golfteknikk", note: "1 av 2", fill: 0.5, missed: false },
      { title: "Ernæring", note: "0 av 1", fill: 0, missed: false },
    ]);
  });

  it("fyller ikke praksisen helt før den er godkjent", () => {
    const practiceMinutes = new Map([["a", 60 * 60]]);
    const waiting = build(course(), { practiceMinutes })
      .rows.get("a")
      ?.cells.get("practice");
    expect(waiting).toMatchObject({ value: "60 av 45 t", done: false });
    expect(waiting?.parts[0].fill).toBeLessThan(1);

    const approved = build(course({ completed: ["p"] }), { practiceMinutes })
      .rows.get("a")
      ?.cells.get("practice");
    expect(approved).toMatchObject({ value: "Fullført", done: true });
  });

  it("teller ferdige per krav og utelater krav kurset ikke har", () => {
    const { columns } = build(course({ completed: ["g1", "g2", "m1"] }));
    expect(columns.map(({ doneCount, id }) => [id, doneCount])).toEqual([
      ["attendance", 0],
      ["pensum", 1],
      ["practice", 0],
      ["exams", 0],
    ]);

    const matrixCourse = course();
    const withoutExams = build({
      ...matrixCourse,
      activities: matrixCourse.activities.filter(
        ({ type }) => type !== "assignment",
      ),
    });
    expect(withoutExams.columns.map(({ id }) => id)).toEqual([
      "attendance",
      "pensum",
      "practice",
    ]);
  });
});
