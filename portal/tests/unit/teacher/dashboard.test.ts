import type { SupabaseClient } from "@supabase/supabase-js";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/features/assessment/assignments/teacher-data", () => ({
  loadTeacherAssignmentQueue: vi.fn(async () => []),
}));
vi.mock("@/features/practice/teacher-data", () => ({
  loadTeacherPracticeQueue: vi.fn(async () => []),
}));

import { loadTeacherDashboard } from "@/features/teacher-dashboard/data";
import {
  findSessionMissingAttendance,
  splitAssignmentQueue,
} from "@/features/teacher-dashboard/queue";

const item = (status: string, id: string) =>
  ({ submissionId: id, status }) as never;

describe("splitAssignmentQueue", () => {
  it("teller kun innsendinger som faktisk venter på læreren", () => {
    const split = splitAssignmentQueue([
      item("submitted", "a"),
      item("revision_required", "b"),
      item("submitted", "c"),
    ]);

    expect(split.awaitingTeacher).toHaveLength(2);
    expect(split.awaitingStudent).toHaveLength(1);
  });

  it("holder rader som venter på studenten i egen gruppe", () => {
    const split = splitAssignmentQueue([item("revision_required", "b")]);

    expect(split.awaitingTeacher).toHaveLength(0);
    expect(split.awaitingStudent.map((row) => row.submissionId)).toEqual(["b"]);
  });
});

describe("findSessionMissingAttendance", () => {
  const now = new Date("2026-09-03T10:00:00Z");

  it("finner siste avholdte samling uten fullstendig oppmøteføring", () => {
    const result = findSessionMissingAttendance(
      [
        { id: "s1", title: "Samling 1", endsAt: "2026-08-01T14:00:00Z" },
        { id: "s2", title: "Samling 2", endsAt: "2026-08-20T14:00:00Z" },
      ],
      new Map([
        ["s1", 12],
        ["s2", 3],
      ]),
      12,
      now,
    );

    expect(result?.id).toBe("s2");
  });

  it("ser bort fra samlinger som ikke er avholdt ennå", () => {
    const result = findSessionMissingAttendance(
      [{ id: "s3", title: "Samling 3", endsAt: "2026-10-01T14:00:00Z" }],
      new Map(),
      12,
      now,
    );

    expect(result).toBeNull();
  });

  it("gir null når alle avholdte samlinger er ført", () => {
    const result = findSessionMissingAttendance(
      [{ id: "s1", title: "Samling 1", endsAt: "2026-08-01T14:00:00Z" }],
      new Map([["s1", 12]]),
      12,
      now,
    );

    expect(result).toBeNull();
  });

  it("velger den nyeste når flere mangler føring", () => {
    const result = findSessionMissingAttendance(
      [
        { id: "s1", title: "Samling 1", endsAt: "2026-08-01T14:00:00Z" },
        { id: "s2", title: "Samling 2", endsAt: "2026-08-20T14:00:00Z" },
      ],
      new Map(),
      12,
      now,
    );

    expect(result?.id).toBe("s2");
  });
});

/** Minimal in-memory Supabase query stub med ærlig eq/in/lt-semantikk. */
function fakeClient(tables: Record<string, Record<string, unknown>[]>) {
  const builder = (data: Record<string, unknown>[]): unknown => ({
    select: () => builder(data),
    eq: (column: string, value: unknown) =>
      builder(data.filter((row) => row[column] === value)),
    neq: (column: string, value: unknown) =>
      builder(data.filter((row) => row[column] !== value)),
    in: (column: string, values: readonly unknown[]) =>
      builder(data.filter((row) => values.includes(row[column]))),
    lt: (column: string, value: string) =>
      builder(data.filter((row) => (row[column] as string) < value)),
    order: () => builder(data),
    limit: () => builder(data),
    then: (
      resolve: (result: { data: unknown[]; error: null }) => unknown,
      reject: (reason: unknown) => unknown,
    ) => Promise.resolve({ data, error: null }).then(resolve, reject),
  });
  return {
    from: (table: string) => builder(tables[table] ?? []),
    rpc: () => Promise.resolve({ data: 0, error: null }),
  } as unknown as SupabaseClient;
}

describe("loadTeacherDashboard — oppmøtesignal (LÆR-01)", () => {
  const now = new Date("2026-09-03T10:00:00Z");

  it("flagger manglende føring for en aktiv deltaker selv om en trukket deltaker har føring på samme samling", async () => {
    const client = fakeClient({
      course_sessions: [
        {
          id: "session-1",
          title: "Samling 1",
          ends_at: "2026-08-01T14:00:00Z",
          course_run_id: "run-1",
          session_type: "regular",
          is_required: true,
        },
      ],
      enrollments: [
        {
          id: "enrollment-active",
          course_run_id: "run-1",
          status: "active",
        },
        {
          id: "enrollment-withdrawn",
          course_run_id: "run-1",
          status: "withdrawn",
        },
      ],
      // Kun den trukne deltakerens rad er ført. Den aktive deltakeren
      // mangler føring, og teller/nevner må derfor gjelde samme
      // aktive enrollment-ID-sett for at dette skal fanges opp.
      attendance_records: [
        {
          session_id: "session-1",
          enrollment_id: "enrollment-withdrawn",
          course_run_id: "run-1",
        },
      ],
    });

    const dashboard = await loadTeacherDashboard(client, "run-1", now);

    expect(dashboard.sessionMissingAttendance?.id).toBe("session-1");
  });

  it("flagger manglende føring for en invitert deltaker — rosteret er alle unntatt trukne, som i oppmøtematrisen", async () => {
    const client = fakeClient({
      course_sessions: [
        {
          id: "session-1",
          title: "Samling 1",
          ends_at: "2026-08-01T14:00:00Z",
          course_run_id: "run-1",
          session_type: "regular",
          is_required: true,
        },
      ],
      enrollments: [
        { id: "enrollment-active", course_run_id: "run-1", status: "active" },
        {
          id: "enrollment-invited",
          course_run_id: "run-1",
          status: "invited",
        },
      ],
      // Den aktive er ført; den inviterte (som møtte uten aktivert konto)
      // mangler. Matrisen viser en tom rad — dashbordet må si det samme.
      attendance_records: [
        {
          session_id: "session-1",
          enrollment_id: "enrollment-active",
          course_run_id: "run-1",
        },
      ],
    });

    const dashboard = await loadTeacherDashboard(client, "run-1", now);

    expect(dashboard.sessionMissingAttendance?.id).toBe("session-1");
  });

  it("gir null når den aktive deltakeren faktisk er ført", async () => {
    const client = fakeClient({
      course_sessions: [
        {
          id: "session-1",
          title: "Samling 1",
          ends_at: "2026-08-01T14:00:00Z",
          course_run_id: "run-1",
          session_type: "regular",
          is_required: true,
        },
      ],
      enrollments: [
        {
          id: "enrollment-active",
          course_run_id: "run-1",
          status: "active",
        },
      ],
      attendance_records: [
        {
          session_id: "session-1",
          enrollment_id: "enrollment-active",
          course_run_id: "run-1",
        },
      ],
    });

    const dashboard = await loadTeacherDashboard(client, "run-1", now);

    expect(dashboard.sessionMissingAttendance).toBeNull();
  });
});
