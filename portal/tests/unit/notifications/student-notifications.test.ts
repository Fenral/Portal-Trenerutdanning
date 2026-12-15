import type { SupabaseClient } from "@supabase/supabase-js";
import { describe, expect, it } from "vitest";

import type { StudentLearningPathView } from "@/features/learning/student-learning-data";
import {
  buildStudentNotifications,
  loadStudentNotifications,
} from "@/features/notifications/student-notifications";

type Row = Record<string, unknown>;

/** Minimal Supabase-stub med ærlige eq/in/is-filtre. */
function fakeClient(
  tables: Record<string, Row[]>,
  rpcs: Record<string, Row[]> = {},
): SupabaseClient {
  const builder = (data: Row[]) => ({
    select: () => builder(data),
    eq: (column: string, value: unknown) =>
      builder(data.filter((row) => row[column] === value)),
    in: (column: string, values: readonly unknown[]) =>
      builder(data.filter((row) => values.includes(row[column]))),
    is: (column: string, value: unknown) =>
      builder(data.filter((row) => (row[column] ?? null) === value)),
    order: () => builder(data),
    then: (
      resolve: (result: { data: Row[]; error: null }) => unknown,
      reject: (reason: unknown) => unknown,
    ) => Promise.resolve({ data, error: null }).then(resolve, reject),
  });
  return {
    from: (table: string) => builder(tables[table] ?? []),
    rpc: (name: string) =>
      Promise.resolve({ data: rpcs[name] ?? [], error: null }),
  } as unknown as SupabaseClient;
}

const NOW = new Date("2026-09-04T10:00:00Z");

const learningPath = {
  enrollmentId: "enr-1",
  courseRunId: "run-1",
  activities: [
    { id: "act-1", title: "Refleksjonsnotat" },
    { id: "act-2", title: "Praksislogg" },
  ],
} as unknown as StudentLearningPathView;

describe("buildStudentNotifications", () => {
  it("viser ny vurdering, ny individuell frist og ny melding, nyeste først", () => {
    const { items: notifications } = buildStudentNotifications({
      now: NOW,
      reviews: [
        {
          id: "rev-1",
          activityId: "act-1",
          activityTitle: "Refleksjonsnotat",
          action: "approve",
          scale: "pass_fail",
          resultValue: "approved",
          at: "2026-09-01T09:00:00Z",
        },
      ],
      deadlines: [
        {
          id: "ovr-1",
          activityId: "act-2",
          activityTitle: "Praksislogg",
          deadline: "2026-10-01T21:59:00Z",
          at: "2026-09-02T09:00:00Z",
        },
      ],
      messages: [
        {
          id: "msg-1",
          enrollmentId: "enr-1",
          counterpartProfileId: "prof-teacher",
          counterpartName: "Kari Lærer",
          at: "2026-09-03T09:00:00Z",
        },
      ],
    });

    expect(notifications.map((item) => item.kind)).toEqual([
      "message",
      "deadline",
      "review",
    ]);
    expect(notifications[0]).toMatchObject({
      label: "Ny melding",
      title: "Kari Lærer",
      href: "/student/messages/enr-1/prof-teacher",
    });
    expect(notifications[1]).toMatchObject({
      label: "Individuell frist",
      title: "Praksislogg",
      href: "/student/assignments/act-2",
    });
    expect(notifications[1].detail).toContain("1. oktober");
    expect(notifications[2]).toMatchObject({
      label: "Vurdering",
      title: "Refleksjonsnotat",
      detail: "Godkjent",
      tone: "success",
      href: "/student/assignments/act-1",
    });
  });

  it("bruker den delte vedtaksmappingen, så en F ikke vises som godkjent", () => {
    const { items } = buildStudentNotifications({
      now: NOW,
      reviews: [
        {
          id: "rev-1",
          activityId: "act-1",
          activityTitle: "Refleksjonsnotat",
          action: "grade",
          scale: "letter",
          resultValue: "F",
          at: "2026-09-03T09:00:00Z",
        },
      ],
      deadlines: [],
      messages: [],
    });

    expect(items[0]).toMatchObject({
      detail: "Karakter F",
      tone: "error",
    });
  });

  it("holder gamle hendelser utenfor: «ny» skal bety ny", () => {
    const { items: notifications } = buildStudentNotifications({
      now: NOW,
      reviews: [
        {
          id: "rev-old",
          activityId: "act-1",
          activityTitle: "Refleksjonsnotat",
          action: "approve",
          scale: "pass_fail",
          resultValue: "approved",
          at: "2026-05-01T09:00:00Z",
        },
      ],
      deadlines: [],
      messages: [],
    });

    expect(notifications).toEqual([]);
  });

  it("begrenser lista, men beholder de nyeste", () => {
    const { items: notifications } = buildStudentNotifications({
      now: NOW,
      limit: 2,
      reviews: [],
      deadlines: [],
      messages: [1, 2, 3, 4].map((index) => ({
        id: `msg-${index}`,
        enrollmentId: "enr-1",
        counterpartProfileId: "prof-teacher",
        counterpartName: "Kari Lærer",
        at: `2026-09-0${index}T09:00:00Z`,
      })),
    });

    expect(notifications.map((item) => item.id)).toEqual([
      "message:msg-4",
      "message:msg-3",
    ]);
  });
});

describe("loadStudentNotifications", () => {
  it("henter de tre hendelsestypene for den innloggede studenten", async () => {
    const client = fakeClient(
      {
        assignment_submissions: [
          { id: "sub-1", enrollment_id: "enr-1", activity_id: "act-1" },
          { id: "sub-other", enrollment_id: "enr-2", activity_id: "act-1" },
        ],
        assignment_reviews: [
          {
            id: "rev-1",
            submission_id: "sub-1",
            action: "request_revision",
            scale: null,
            result_value: null,
            reviewed_at: "2026-09-01T09:00:00Z",
          },
          {
            id: "rev-other",
            submission_id: "sub-other",
            action: "approve",
            scale: "pass_fail",
            result_value: "approved",
            reviewed_at: "2026-09-01T09:00:00Z",
          },
        ],
        assignment_deadline_overrides: [
          {
            id: "ovr-1",
            enrollment_id: "enr-1",
            activity_id: "act-2",
            deadline: "2026-10-01T21:59:00Z",
            created_at: "2026-09-02T09:00:00Z",
          },
        ],
        messages: [
          {
            id: "msg-1",
            enrollment_id: "enr-1",
            sender_profile_id: "prof-teacher",
            recipient_profile_id: "prof-student",
            created_at: "2026-09-03T09:00:00Z",
            read_at: null,
          },
          {
            id: "msg-read",
            enrollment_id: "enr-1",
            sender_profile_id: "prof-teacher",
            recipient_profile_id: "prof-student",
            created_at: "2026-09-03T09:30:00Z",
            read_at: "2026-09-03T10:00:00Z",
          },
        ],
      },
      {
        message_thread_counterparts: [
          { profile_id: "prof-teacher", display_name: "Kari Lærer" },
        ],
      },
    );

    const { items: notifications } = await loadStudentNotifications(client, {
      learningPath,
      viewerProfileId: "prof-student",
      now: NOW,
    });

    expect(notifications.map((item) => item.kind)).toEqual([
      "message",
      "deadline",
      "review",
    ]);
    expect(notifications[0].title).toBe("Kari Lærer");
    expect(notifications[2].detail).toBe("Må utbedres");
  });

  it("gir tom liste uten hendelser", async () => {
    const notifications = await loadStudentNotifications(
      fakeClient({
        assignment_submissions: [],
        assignment_reviews: [],
        assignment_deadline_overrides: [],
        messages: [],
      }),
      { learningPath, viewerProfileId: "prof-student", now: NOW },
    );

    expect(notifications).toEqual({ items: [], totalInWindow: 0 });
  });
});
