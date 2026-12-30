import type { SupabaseClient } from "@supabase/supabase-js";
import { describe, expect, it } from "vitest";

import type { TeacherParticipantListItem } from "@/features/attendance/teacher-data";
import {
  cohortMedians,
  loadFollowUpByEnrollment,
} from "@/features/pace/teacher-follow-up-data";

import { attemptsRpc } from "../support/attempts";

type Row = Record<string, unknown>;

function fakeClient(
  tables: Record<string, Row[]>,
  failing: readonly string[] = [],
): SupabaseClient {
  const builder = (table: string, data: Row[]) => ({
    select: () => builder(table, data),
    eq: (column: string, value: unknown) =>
      builder(
        table,
        data.filter((row) => row[column] === value),
      ),
    in: (column: string, values: readonly unknown[]) =>
      builder(
        table,
        data.filter((row) => values.includes(row[column])),
      ),
    order: () => builder(table, data),
    then: (
      resolve: (result: unknown) => unknown,
      reject: (reason: unknown) => unknown,
    ) =>
      Promise.resolve(
        failing.includes(table)
          ? { data: null, error: { message: "column does not exist" } }
          : { data, error: null },
      ).then(resolve, reject),
  });
  return {
    from: (table: string) => builder(table, tables[table] ?? []),
    rpc: attemptsRpc(tables),
  } as unknown as SupabaseClient;
}

const NOW = new Date("2026-12-19T12:00:00Z");

function participant(
  enrollmentId: string,
  attendance: Readonly<{ ratio: number; recorded: number }>,
): TeacherParticipantListItem {
  return {
    enrollmentId,
    courseRunId: "run-1",
    studentName: enrollmentId,
    clubName: "Klubb",
    courseTitle: "Trener 2",
    status: "active",
    progressPercentage: 50,
    attendancePercentage: Math.floor(attendance.ratio * 100),
    attendanceRawRatio: attendance.ratio,
    attendanceRecordedSessionCount: attendance.recorded,
    attendanceMet: false,
    modules: [
      {
        id: "mod-1",
        title: "Modul",
        sortOrder: 1,
        completedCount: 0,
        totalCount: 2,
        percentage: 0,
        activities: [
          {
            id: "act-plan",
            title: "Periodeplan",
            completed: false,
            kind: "content",
            required: true,
            sortOrder: 1,
          },
          {
            id: "act-praksis",
            title: "Klubbpraksis",
            completed: false,
            kind: "content",
            required: true,
            sortOrder: 2,
          },
        ],
      },
    ],
  };
}

const tables: Record<string, Row[]> = {
  pace_plans: [],
  assignment_definitions: [
    { activity_id: "act-plan", default_deadline: "2026-10-15T21:59:00Z" },
  ],
  assignment_deadline_overrides: [],
  assignment_submissions: [
    {
      enrollment_id: "levert",
      activity_id: "act-plan",
      status: "submitted",
    },
  ],
  practice_definitions: [
    {
      activity_id: "act-praksis",
      required_minutes: 2700,
      deadline_on: "2027-01-05",
    },
  ],
  practice_entries: [
    { enrollment_id: "levert", activity_id: "act-praksis", minutes: 2000 },
  ],
};

describe("loadFollowUpByEnrollment", () => {
  it("bygger grunnene fra oppmøte, frister og praksis", async () => {
    const signals = await loadFollowUpByEnrollment(
      fakeClient(tables),
      [
        participant("borte", { ratio: 0.5, recorded: 3 }),
        participant("levert", { ratio: 1, recorded: 3 }),
      ],
      NOW,
    );

    expect(signals.borte?.level).toBe("followUp");
    expect(signals.borte?.reasons.map((reason) => reason.text)).toEqual([
      "1 frist utløpt",
      "Oppmøte 50 %",
      "Praksis 0 av 45 t",
    ]);
    // Levert og til vurdering er ikke en utløpt frist; praksisen er godt i gang.
    expect(signals.levert).toMatchObject({ level: "ok", reasons: [] });
  });

  it("faller tilbake uten praksisgrunn når praksistabellen ikke svarer", async () => {
    const signals = await loadFollowUpByEnrollment(
      fakeClient(tables, ["practice_definitions"]),
      [participant("levert", { ratio: 1, recorded: 3 })],
      NOW,
    );
    expect(signals.levert?.level).toBe("ok");
  });
});

describe("cohortMedians", () => {
  it("gir median per kurs og hopper over små kull", () => {
    const rows = [
      ...[10, 20, 30, 40, 50].map((progressPercentage) => ({
        courseRunId: "a",
        progressPercentage,
      })),
      ...[10, 90].map((progressPercentage) => ({
        courseRunId: "b",
        progressPercentage,
      })),
    ];
    const medians = cohortMedians(rows);
    expect(medians.get("a")).toBe(30);
    expect(medians.has("b")).toBe(false);
  });
});
