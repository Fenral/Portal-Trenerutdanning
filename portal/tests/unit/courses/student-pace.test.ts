import type { SupabaseClient } from "@supabase/supabase-js";
import { describe, expect, it } from "vitest";

import type { StudentLearningPathView } from "@/features/learning/student-learning-data";
import { describePace } from "@/features/pace/describe-pace";
import { loadStudentPace } from "@/features/pace/student-pace";

import { attemptsRpc } from "../support/attempts";

type Row = Record<string, unknown>;

function fakeClient(tables: Record<string, Row[]>): SupabaseClient {
  const builder = (data: Row[]) => ({
    select: () => builder(data),
    eq: (column: string, value: unknown) =>
      builder(data.filter((row) => row[column] === value)),
    in: (column: string, values: readonly unknown[]) =>
      builder(data.filter((row) => values.includes(row[column]))),
    order: (column: string, options?: { ascending?: boolean }) => {
      const direction = options?.ascending === false ? -1 : 1;
      return builder(
        [...data].sort((a, b) => {
          const left = a[column] as number | string;
          const right = b[column] as number | string;
          return (left < right ? -1 : left > right ? 1 : 0) * direction;
        }),
      );
    },
    then: (
      resolve: (result: { data: Row[]; error: null }) => unknown,
      reject: (reason: unknown) => unknown,
    ) => Promise.resolve({ data, error: null }).then(resolve, reject),
  });
  return {
    from: (table: string) => builder(tables[table] ?? []),
    rpc: attemptsRpc(tables),
  } as unknown as SupabaseClient;
}

const NOW = new Date("2026-09-04T10:00:00Z");

function learningPath(percentage: number): StudentLearningPathView {
  return {
    enrollmentId: "enr-1",
    courseRunId: "run-1",
    percentage,
    modules: [
      {
        activities: [{ id: "act-1", completed: false, required: true }],
      },
    ],
  } as unknown as StudentLearningPathView;
}

const tables: Record<string, Row[]> = {
  pace_plans: [
    {
      id: "plan-1",
      course_run_id: "run-1",
      green_lag: 5,
      red_lag: 15,
      version: 1,
    },
  ],
  pace_milestones: [
    { plan_id: "plan-1", at: "2026-08-01T00:00:00Z", percent: 50 },
  ],
  assignment_definitions: [],
  assignment_deadline_overrides: [],
  assignment_submissions: [],
};

describe("loadStudentPace", () => {
  it("gjenbruker terskelen fra kursets plan: i rute, litt bak, må følges opp", async () => {
    const client = fakeClient(tables);

    await expect(
      loadStudentPace(learningPath(50), { client, now: NOW }),
    ).resolves.toBe("green");
    await expect(
      loadStudentPace(learningPath(40), { client, now: NOW }),
    ).resolves.toBe("yellow");
    await expect(
      loadStudentPace(learningPath(20), { client, now: NOW }),
    ).resolves.toBe("red");
  });

  it("gir ingen status når kurset ikke har en plan", async () => {
    const client = fakeClient({ ...tables, pace_plans: [] });

    await expect(
      loadStudentPace(learningPath(20), { client, now: NOW }),
    ).resolves.toBeNull();
  });

  it("gir ingen status når planen mangler milepæler — ellers ville alle vært «I rute»", async () => {
    const client = fakeClient({ ...tables, pace_milestones: [] });

    await expect(
      loadStudentPace(learningPath(20), { client, now: NOW }),
    ).resolves.toBeNull();
  });
});

describe("describePace", () => {
  it("gir tekst og tone for hvert nivå", () => {
    expect(describePace("green")).toMatchObject({
      label: "I rute",
      tone: "success",
    });
    expect(describePace("yellow")).toMatchObject({
      label: "Litt bak",
      tone: "warning",
    });
    expect(describePace("red")).toMatchObject({
      label: "Må følges opp",
      tone: "error",
    });
  });
});
