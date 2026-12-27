import { describe, expect, it, vi } from "vitest";

import { processOutboxOnce } from "@/features/notifications/process-outbox";

const NOW = new Date("2026-12-27T10:00:00Z");

function setup(createdAt: string, payload: Record<string, unknown>) {
  const rpc = vi.fn(async (name: string) => ({
    data:
      name === "claim_notification_events"
        ? [
            {
              id: "e1",
              event_type: "notification.email",
              attempts: 1,
              created_at: createdAt,
              payload: { enrollmentId: "en1", ...payload },
            },
          ]
        : null,
    error: null,
  }));
  const rows: Record<string, unknown> = {
    enrollments: { id: "en1", profile_id: "p1", course_run_id: "c1" },
    profiles: {
      display_name: "Kari Test",
      normalized_email: "kari@example.invalid",
    },
    course_runs: { title: "Trener 2 · 2027" },
  };
  const from = (table: string) => ({
    select: () => ({
      eq: () => ({ single: async () => ({ data: rows[table], error: null }) }),
    }),
  });
  const sendEmail = vi.fn(async () => ({ providerMessageId: "m1" }));
  const run = () =>
    processOutboxOnce({
      client: { rpc, from } as never,
      transport: { sendEmail, sendInvitation: vi.fn() },
      activationBaseUrl: "https://portal.example.invalid/activate",
      portalUrl: "https://portal.example.invalid",
      now: () => NOW,
    });
  return { rpc, run, sendEmail };
}

describe("processOutboxOnce", () => {
  it("skriver ny frist som norsk dato", async () => {
    const { run, sendEmail } = setup("2026-12-27T09:58:00Z", {
      template: "new_deadline",
      deadlineAt: "2027-05-20T21:59:00Z",
    });
    await run();
    expect(sendEmail).toHaveBeenCalledWith(
      expect.objectContaining({
        text: expect.stringContaining("Frist: 20. mai 2027."),
      }),
    );
  });

  it("skriver hvilken samling som er endret", async () => {
    const { run, sendEmail } = setup("2026-12-27T09:58:00Z", {
      template: "session_change",
      detail: "Avlyst: Samling 2",
    });
    await run();
    expect(sendEmail).toHaveBeenCalledWith(
      expect.objectContaining({
        text: expect.stringContaining("Avlyst: Samling 2."),
      }),
    );
  });

  it("sender ikke varsler som har ligget i mer enn tre dager", async () => {
    const { rpc, run, sendEmail } = setup("2026-12-20T09:58:00Z", {
      template: "review_result",
    });
    await run();
    expect(sendEmail).not.toHaveBeenCalled();
    expect(rpc).toHaveBeenCalledWith("complete_notification_event", {
      target_event_id: "e1",
      target_provider_message_id: "not-sent:expired",
    });
  });
});
