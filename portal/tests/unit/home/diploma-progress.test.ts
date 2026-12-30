import { describe, expect, it } from "vitest";

import { buildDiplomaProgress } from "@/features/home/diploma-progress";

type Input = Parameters<typeof buildDiplomaProgress>[0];

const theme = (id: string, done: number, total: number) => ({
  id,
  title: id,
  completedCount: done,
  totalCount: total,
  activities: Array.from({ length: total }, (_, index) => ({
    id: `${id}-${index}`,
    activityType: "lesson",
    required: true,
    completed: index < done,
    submissionState: null,
    access: { state: "open" },
  })),
});

function input(overrides: Partial<Input> = {}, attendanceDone = false): Input {
  return {
    issued: false,
    learningPath: {
      courseRunId: "run-1",
      modules: [theme("a", 2, 2), theme("b", 1, 2)],
      activities: [
        { activityType: "practice", required: true, completed: false },
      ],
    },
    stats: {
      pensum: { percentage: 75, done: 3, total: 4 },
      practice: {
        logged: "46,5 t",
        required: "90 t",
        done: false,
        fraction: 46.5 / 90,
      },
    },
    attendance: {
      sessions: [
        { cell: { state: "present" } },
        { cell: { state: "absent" } },
        { cell: { state: "partial" } },
        { cell: { state: "unrecorded" } },
      ],
      total: {},
    },
    studyPlan: {
      gates: [
        { id: "attendance", done: attendanceDone },
        { id: "exams", done: false },
      ],
      exams: [{ done: true }, { done: false }],
    },
    ...overrides,
  } as unknown as Input;
}

const rowOf = (value: Input, id: string) =>
  buildDiplomaProgress(value).rows.find((row) => row.id === id)!;

describe("buildDiplomaProgress", () => {
  it("viser ett steg per rute, og bare det som er gjort er fylt", () => {
    expect(rowOf(input(), "attendance")).toMatchObject({
      value: "2 av 4",
      tiles: [1, 0, 1, 0],
    });
    expect(rowOf(input(), "pensum")).toMatchObject({
      value: "3 av 4",
      tiles: [1, 1, 1, 0],
    });
    expect(rowOf(input(), "practice")).toMatchObject({
      prefix: "52 % · ",
      value: "46,5 av 90 t",
    });
    expect(rowOf(input(), "exams")).toMatchObject({
      value: "1 av 2",
      tiles: [1, 0],
    });
  });

  it("fyller hele raden når kravet er oppfylt, også med et fravær", () => {
    expect(rowOf(input({}, true), "attendance")).toMatchObject({
      value: "2 av 4",
      done: true,
      tiles: [1, 1, 1, 1],
    });
  });

  it("har ikke eksamen på Trener 1", () => {
    const studyPlan = { gates: [], exams: [{ done: false }] };
    const { rows } = buildDiplomaProgress(
      input({ studyPlan } as unknown as Partial<Input>),
    );
    expect(rows.map((row) => row.id)).toEqual([
      "attendance",
      "pensum",
      "practice",
    ]);
  });

  it("er helt utfylt når diplomet er utstedt", () => {
    const progress = buildDiplomaProgress(input({ issued: true }));
    expect(progress.complete).toBe(true);
    expect(progress.rows.flatMap((row) => row.tiles)).toSatisfy(
      (tiles: number[]) => tiles.every((tile) => tile === 1),
    );
  });
});

describe("praksis som stolpe", () => {
  const practice = (completed: boolean) => {
    const base = input();
    return rowOf(
      {
        ...base,
        stats: {
          ...base.stats,
          practice: {
            logged: "90 t",
            required: "90 t",
            done: true,
            fraction: 1,
          },
        },
        learningPath: {
          ...base.learningPath,
          activities: [{ activityType: "practice", required: true, completed }],
        },
      } as unknown as Input,
      "practice",
    );
  };

  it("er én stolpe med andelen timer", () => {
    const { tiles } = rowOf(input(), "practice");
    expect(tiles).toHaveLength(1);
    expect(tiles[0]).toBeCloseTo(46.5 / 90);
  });

  it("er ikke helt full før praksisen er godkjent", () => {
    expect(practice(false).tiles[0]).toBeLessThan(1);
    expect(practice(false)).toMatchObject({
      prefix: "100 % · ",
      value: "90 av 90 t",
    });
    expect(practice(true).tiles).toEqual([1]);
  });
});
