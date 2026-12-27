import type { SupabaseClient } from "@supabase/supabase-js";
import { describe, expect, it } from "vitest";

import { loadCourseSchedule } from "@/features/learning/course-timeline-data";
import type { StudentLearningPathView } from "@/features/learning/student-learning-data";

import { attemptsRpc } from "../support/attempts";

type Row = Record<string, unknown>;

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

const learningPath = {
  id: "path-1",
  courseRunId: "run-1",
  enrollmentId: "enr-1",
  activities: [
    {
      id: "a1",
      title: "Refleksjonsnotat",
      activityType: "assignment",
      completionMode: "submission_approved",
      required: true,
      completed: false,
      access: { state: "open" },
      submissionState: null,
    },
  ],
} as unknown as StudentLearningPathView;

function tables(overrides: Row[]): Record<string, Row[]> {
  return {
    course_sessions: [],
    assignment_definitions: [
      { activity_id: "a1", default_deadline: "2026-11-06T12:00:00Z" },
    ],
    assignment_deadline_overrides: overrides,
  };
}

/** STU-02: fristen neste-steg-kortet viser hentes herfra. */
describe("loadCourseSchedule – gjeldende frist", () => {
  it("bruker standardfristen når studenten ikke har fått utsettelse", async () => {
    const schedule = await loadCourseSchedule(
      fakeClient(tables([])),
      learningPath,
      now,
    );

    expect(
      schedule.timeline.events.find((event) => event.id === "deadline-a1")
        ?.dateLabel,
    ).toBe("6. nov.");
  });

  it("lar den individuelle overstyringen slå standardfristen", async () => {
    const schedule = await loadCourseSchedule(
      fakeClient(
        tables([
          {
            activity_id: "a1",
            enrollment_id: "enr-1",
            deadline: "2026-12-12T12:00:00Z",
          },
        ]),
      ),
      learningPath,
      now,
    );

    expect(
      schedule.timeline.events.find((event) => event.id === "deadline-a1")
        ?.dateLabel,
    ).toBe("12. des.");
  });

  it("plukker ikke opp en annen students utsettelse", async () => {
    const schedule = await loadCourseSchedule(
      fakeClient(
        tables([
          {
            activity_id: "a1",
            enrollment_id: "enr-2",
            deadline: "2026-12-12T12:00:00Z",
          },
        ]),
      ),
      learningPath,
      now,
    );

    expect(
      schedule.timeline.events.find((event) => event.id === "deadline-a1")
        ?.dateLabel,
    ).toBe("6. nov.");
  });
});
