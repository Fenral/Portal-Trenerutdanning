import type { SupabaseClient } from "@supabase/supabase-js";
import { describe, expect, it } from "vitest";

import type { StudentLearningPathView } from "@/features/learning/student-learning-data";
import { loadStudentStudyTrack } from "@/features/learning/study-track-data";

import { attemptsRpc } from "../support/attempts";

type Row = Record<string, unknown>;

/** Minimal Supabase-stub med ærlige eq/in-filtre og maybeSingle. */
function fakeClient(tables: Record<string, Row[]>): SupabaseClient {
  const builder = (data: Row[]) => ({
    select: () => builder(data),
    eq: (column: string, value: unknown) =>
      builder(data.filter((row) => row[column] === value)),
    in: (column: string, values: readonly unknown[]) =>
      builder(data.filter((row) => values.includes(row[column]))),
    order: () => builder(data),
    maybeSingle: () => Promise.resolve({ data: data[0] ?? null, error: null }),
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

const now = new Date("2026-09-03T10:00:00Z");

/**
 * Alle obligatoriske aktiviteter er fullført — men fullføringsporten
 * (oppmøteterskelen m.m.) har ikke sluppet studenten gjennom ennå.
 */
const learningPath = {
  id: "path-1",
  courseRunId: "run-1",
  enrollmentId: "enr-1",
  activities: [
    {
      id: "act-1",
      title: "Refleksjonsnotat",
      activityType: "assignment",
      completionMode: "submission_approved",
      required: true,
      completed: true,
      access: { state: "completed" },
      submissionState: null,
    },
  ],
} as unknown as StudentLearningPathView;

function tables(enrollmentStatus: string): Record<string, Row[]> {
  return {
    course_sessions: [
      {
        id: "s1",
        course_run_id: "run-1",
        title: "Samling 1",
        starts_at: "2026-02-15T08:00:00Z",
        ends_at: "2026-02-15T16:00:00Z",
        location_text: null,
      },
    ],
    assignment_definitions: [
      { activity_id: "act-1", default_deadline: "2026-03-01T22:00:00Z" },
    ],
    assignment_deadline_overrides: [],
    practice_definitions: [],
    enrollments: [{ id: "enr-1", status: enrollmentStatus }],
  };
}

describe("loadStudentStudyTrack", () => {
  it("viser ikke «Fullført kurs» fra aktivitetssummen når porten ikke har åpnet", async () => {
    const track = await loadStudentStudyTrack(
      fakeClient(tables("active")),
      learningPath,
      now,
    );

    const goal = track.nodes.at(-1)!;
    expect(goal.kind).toBe("goal");
    expect(goal.state).not.toBe("done");
    expect(goal.dateLabel).toBe("Målet");
  });

  it("markerer sluttmålet oppnådd når fullføringsporten har satt completed", async () => {
    const track = await loadStudentStudyTrack(
      fakeClient(tables("completed")),
      learningPath,
      now,
    );

    const goal = track.nodes.at(-1)!;
    expect(goal.state).toBe("done");
    expect(goal.dateLabel).toBe("Oppnådd");
  });
});
