import { describe, expect, it, vi } from "vitest";

import { courseFactsText } from "@/features/notifications/course-notices";
import { processOutboxOnce } from "@/features/notifications/process-outbox";

const NOW = new Date("2027-03-02T09:00:00Z");
const PORTAL = "https://portal.example.invalid";

const SESSIONS = [
  {
    title: "Samling 1",
    starts_at: "2027-01-10T08:00:00Z",
    ends_at: "2027-01-12T15:00:00Z",
    location_text: "Losby GK",
  },
  {
    title: "Samling 2",
    starts_at: "2027-04-10T08:00:00Z",
    ends_at: "2027-04-12T15:00:00Z",
    location_text: "Haga GK",
  },
];

/** Én hendelse i køen, og en database som svarer med det som står her. */
function setup(
  payload: Record<string, unknown>,
  changes: Readonly<Record<string, unknown>> = {},
) {
  const rows: Record<string, unknown> = {
    enrollments: {
      id: "en1",
      profile_id: "p1",
      course_run_id: "c1",
      status: "active",
    },
    profiles: { display_name: "Emil Berg", normalized_email: "emil@x.invalid" },
    course_runs: {
      title: "Trener 3 · 2027",
      status: "active",
      location_name: "Losby GK",
    },
    role_assignments: { revoked_at: null },
    ...changes,
  };
  const lists: Record<string, unknown[]> = {
    course_sessions: SESSIONS,
    role_assignments: [
      {
        profiles: {
          display_name: "Liv Lærer",
          normalized_email: "liv@x.invalid",
          phone: "912 34 567",
        },
      },
    ],
  };
  const from = (table: string) => {
    const one = async () => ({ data: rows[table] ?? null, error: null });
    const result = {
      data: lists[table] ?? [],
      error: null,
      single: one,
      maybeSingle: one,
      eq: () => result,
      in: () => result,
      is: () => result,
      order: () => result,
    };
    return { select: () => result };
  };
  const rpc = async (name: string) => ({
    data:
      name === "claim_notification_events"
        ? [
            {
              id: "e1",
              event_type: "notification.email",
              attempts: 1,
              created_at: NOW.toISOString(),
              payload,
            },
          ]
        : null,
    error: null,
  });
  const sendEmail = vi.fn(
    async (_message: { to: string; subject: string; text: string }) => ({
      providerMessageId: "m1",
    }),
  );
  const run = () =>
    processOutboxOnce({
      client: { rpc, from } as never,
      transport: { sendEmail, sendInvitation: vi.fn() },
      activationBaseUrl: `${PORTAL}/activate`,
      portalUrl: PORTAL,
      now: () => NOW,
    });
  return { run, sendEmail };
}

const ASSIGNED = {
  template: "teacher_assigned",
  assignmentId: "a1",
  recipientProfileId: "p1",
  courseRunId: "c1",
  path: "/teacher?kurs=c1",
};
const MOVED = {
  template: "course_moved",
  enrollmentId: "en1",
  courseRunId: "c1",
  path: "/student/sessions?kurs=c1",
};

describe("fakta om kurset i e-posten", () => {
  it("tar ut samlinger som er holdt, og sier fra når stedet er et annet", () => {
    const text = courseFactsText(
      {
        location: "Losby GK",
        sessions: SESSIONS.map((session) => ({
          title: session.title,
          startsAt: session.starts_at,
          endsAt: session.ends_at,
          location: session.location_text,
        })),
        teachers: [],
      },
      NOW,
      { teachers: true },
    );
    expect(text).toContain("Sted: Losby GK");
    expect(text).not.toContain("Samling 1");
    expect(text).toMatch(/- Samling 2: 10\..12\. april 2027, Haga GK/);
    expect(text).not.toContain("Kurslærer:");
  });
});

describe("beskjed til ny kurslærer", () => {
  it("har lenke til kurset, og sier at deltakerne ser kontaktinfoen", async () => {
    const { run, sendEmail } = setup(ASSIGNED);
    await run();
    const message = sendEmail.mock.calls[0][0];
    expect(message.subject).toBe("Du er kurslærer på Trener 3 · 2027");
    expect(message.text).toContain(`${PORTAL}/teacher?kurs=c1`);
    expect(message.text).toContain("Samling 2");
    expect(message.text).toContain("under Hjelp");
  });

  it.each([
    [
      "tatt av kurset igjen",
      { role_assignments: { revoked_at: "2027-03-01" } },
    ],
    ["kurset er avlyst", { course_runs: { title: "T", status: "cancelled" } }],
  ])("sendes ikke når %s", async (_why, changes) => {
    const { run, sendEmail } = setup(ASSIGNED, changes);
    await run();
    expect(sendEmail).not.toHaveBeenCalled();
  });
});

describe("beskjed til deltaker", () => {
  it("som flyttes, får nytt sted, datoer og kurslærer", async () => {
    const { run, sendEmail } = setup(MOVED);
    await run();
    const { text } = sendEmail.mock.calls[0][0];
    expect(text).toContain("Alt du har gjort, følger med.");
    expect(text).toContain("Sted: Losby GK");
    expect(text).toContain("- Liv Lærer, 912 34 567, liv@x.invalid");
  });

  it("sendes ikke når deltakeren er flyttet videre", async () => {
    const { run, sendEmail } = setup({ ...MOVED, courseRunId: "c0" });
    await run();
    expect(sendEmail).not.toHaveBeenCalled();
  });

  it("får vite hvorfor kurset er avlyst, også etter at hen er tatt av", async () => {
    const { run, sendEmail } = setup(
      {
        template: "course_cancelled",
        enrollmentId: "en1",
        info: "For få påmeldte",
      },
      {
        enrollments: {
          id: "en1",
          profile_id: "p1",
          course_run_id: "c1",
          status: "withdrawn",
        },
      },
    );
    await run();
    const message = sendEmail.mock.calls[0][0];
    expect(message.subject).toBe("Trener 3 · 2027 er avlyst");
    expect(message.text).toContain("For få påmeldte");
    expect(message.text).toContain("tatt vare på");
  });
});
