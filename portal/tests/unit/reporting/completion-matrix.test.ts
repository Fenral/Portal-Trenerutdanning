import { describe, expect, it } from "vitest";

import {
  buildCompletionMatrix,
  reminderItems,
  type MatrixCourse,
} from "@/features/reporting/completion-matrix";

const course = (
  id: string,
  completed: readonly string[],
  overrides: Partial<MatrixCourse["participants"][number]> = {},
): MatrixCourse => ({
  courseRunId: id,
  activities: [
    {
      id: `${id}-g1`,
      title: "Grep",
      type: "lesson",
      moduleTitle: "Golfteknikk",
    },
    {
      id: `${id}-g2`,
      title: "Sving",
      type: "lesson",
      moduleTitle: "Golfteknikk",
    },
    { id: `${id}-e`, title: "Mat", type: "lesson", moduleTitle: "Ernæring" },
    { id: `${id}-p`, title: "Praksis", type: "practice", moduleTitle: "Klubb" },
  ],
  participants: [
    {
      enrollmentId: `${id}-1`,
      name: `Deltaker ${id}`,
      email: "deltaker@example.no",
      club: "Oslo GK",
      complete: false,
      attendanceMet: true,
      attendancePercentage: 100,
      completed: completed.map((key) => `${id}-${key}`),
      ...overrides,
    },
  ],
});

const labels = new Map([
  ["a", "Oslo"],
  ["b", "Fana"],
]);

describe("buildCompletionMatrix", () => {
  it("viser fullført og mangler per pensumtema", () => {
    const { columns, rows } = buildCompletionMatrix(
      [course("a", ["g1", "g2"])],
      labels,
      { onlyMissing: false },
    );
    expect(columns.map((column) => column.label)).toEqual([
      "Oppmøte",
      "Golfteknikk",
      "Ernæring",
      "Praksis",
    ]);
    expect(rows[0].missing).toEqual(["Ernæring", "Praksis"]);
    expect(rows[0].courseLabel).toBe("Oslo");
  });

  it("viser hvor langt et halvferdig tema er kommet", () => {
    const { rows } = buildCompletionMatrix([course("a", ["g1"])], labels, {
      onlyMissing: false,
    });
    expect(rows[0].cells.get("pensum:golfteknikk")).toEqual({
      done: false,
      progress: "1 av 2",
    });
  });

  it("slår sammen samme tema på flere kurs", () => {
    const { columns, rows } = buildCompletionMatrix(
      [course("a", []), course("b", [])],
      labels,
      { onlyMissing: false },
    );
    expect(columns).toHaveLength(4);
    expect(rows).toHaveLength(2);
  });

  it("kan vise bare dem som mangler noe", () => {
    const { rows } = buildCompletionMatrix(
      [
        course("a", ["g1", "g2", "e", "p"], { complete: true }),
        course("b", ["e"]),
      ],
      labels,
      { onlyMissing: true },
    );
    expect(rows.map((row) => row.courseRunId)).toEqual(["b"]);
  });

  it("påminner bare dem som mangler noe, om akkurat det", () => {
    const matrix = buildCompletionMatrix(
      [
        course("a", ["g1", "g2", "e", "p"], { complete: true }),
        course("b", ["e"]),
      ],
      labels,
      { onlyMissing: false },
    );
    const items = reminderItems(matrix);
    expect(items.map((item) => item.enrollmentId)).toEqual(
      matrix.rows
        .filter((row) => row.courseRunId === "b")
        .map((row) => row.enrollmentId),
    );
    expect(items[0].missing).toContain("Golfteknikk");
    expect(items[0].missing).not.toContain("Ernæring");
  });
});
