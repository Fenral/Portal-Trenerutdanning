import { describe, expect, it, vi } from "vitest";

import { processOutboxOnce } from "@/features/notifications/process-outbox";

const NOW = new Date("2026-12-27T10:00:00Z");

function setup(
  createdAt: string,
  payload: Record<string, unknown>,
  extraRows: Record<string, unknown> = {},
  accounts: readonly Record<string, unknown>[] = [],
) {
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
    ...extraRows,
  };
  const from = (table: string) => ({
    select: () => ({
      eq: () => ({
        // user_accounts leses som liste, uten single().
        data: accounts,
        error: null,
        single: async () => ({ data: rows[table], error: null }),
        maybeSingle: async () => ({ data: rows[table] ?? null, error: null }),
      }),
    }),
  });
  const sendEmail = vi.fn(async () => ({ providerMessageId: "m1" }));
  const client = { rpc, from };
  const run = () =>
    processOutboxOnce({
      client: client as never,
      transport: { sendEmail, sendInvitation: vi.fn() },
      activationBaseUrl: "https://portal.example.invalid/activate",
      portalUrl: "https://portal.example.invalid",
      now: () => NOW,
    });
  return { client, rpc, run, sendEmail };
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

  it("lenker påminnelsen rett til kravet og sier hvor den skrus av", async () => {
    const { run, sendEmail } = setup("2026-12-27T09:58:00Z", {
      template: "deadline_reminder",
      detail: "Periodeplan",
      dueDate: "2027-05-20",
      path: "/student/assignments?kurs=c1",
    });
    await run();
    const [message] = sendEmail.mock.calls[0] as unknown as [{ text: string }];
    expect(message.text).toContain("Det gjelder: Periodeplan.");
    expect(message.text).toContain("Frist: 20. mai 2027.");
    expect(message.text).toContain(
      "https://portal.example.invalid/student/assignments?kurs=c1",
    );
    expect(message.text).toContain(
      "https://portal.example.invalid/student/hjelp#varsler",
    );
  });

  it.each([
    ["p1", "/student/messages"],
    ["larer", "/teacher/inbox/en1?kurs=c1"],
  ])("lenker meldingsvarselet til %s rett til samtalen", async (id, path) => {
    const { run, sendEmail } = setup("2026-12-27T09:58:00Z", {
      template: "message_received",
      enrollmentId: "en1",
      recipientProfileId: id,
    });
    await run();
    const [message] = sendEmail.mock.calls[0] as unknown as [{ text: string }];
    expect(message.text).toContain(`https://portal.example.invalid${path}`);
  });

  it("følger aldri en lenke ut av portalen", async () => {
    const { run, sendEmail } = setup("2026-12-27T09:58:00Z", {
      template: "session_reminder",
      path: "//annet.example.invalid",
    });
    await run();
    const [message] = sendEmail.mock.calls[0] as unknown as [{ text: string }];
    expect(message.text).not.toContain("annet.example.invalid");
  });

  it("sender beskjeden fra tavla med kurslærerens kontaktinfo", async () => {
    const { run, sendEmail } = setup(
      "2026-12-27T09:58:00Z",
      {
        template: "announcement",
        announcementId: "a1",
        path: "/student/tavle?kurs=c1",
      },
      {
        course_announcements: {
          title: "Ta med regntøy",
          body: "Vi er ute hele lørdagen.",
          link_url: null,
          contact_info: "Lars Lærer, 900 00 000",
        },
      },
    );
    await run();
    const [message] = sendEmail.mock.calls[0] as unknown as [
      { subject: string; text: string },
    ];
    expect(message.subject).toBe("Trener 2 · 2027: Ta med regntøy");
    expect(message.text).toContain("Vi er ute hele lørdagen.");
    expect(message.text).toContain("Denne e-posten kan ikke besvares.");
    expect(message.text).toContain("Kontakt Lars Lærer, 900 00 000");
    expect(message.text).toContain(
      "https://portal.example.invalid/student/tavle?kurs=c1",
    );
  });

  it("sender ikke en beskjed som er slettet fra tavla", async () => {
    const { rpc, run, sendEmail } = setup("2026-12-27T09:58:00Z", {
      template: "announcement",
      announcementId: "a1",
    });
    await run();
    expect(sendEmail).not.toHaveBeenCalled();
    expect(rpc).toHaveBeenCalledWith("complete_notification_event", {
      target_event_id: "e1",
      target_provider_message_id: "not-sent:announcement-deleted",
    });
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

  it("skriver hva som mangler i påminnelsen fra administrator", async () => {
    const { run, sendEmail } = setup("2026-12-27T09:58:00Z", {
      template: "missing_reminder",
      detail: "Oppmøte, Ernæring",
      path: "/student/studieplan?kurs=c1",
    });
    await run();
    const [message] = sendEmail.mock.calls[0] as unknown as [
      { subject: string; text: string },
    ];
    expect(message.subject).toBe("Dette gjenstår i Trener 2 · 2027");
    expect(message.text).toContain("Det gjelder: Oppmøte, Ernæring.");
    expect(message.text).toContain("/student/studieplan?kurs=c1");
  });

  it("minner ikke om innlogging når deltakeren har logget inn", async () => {
    const { client, rpc, run, sendEmail } = setup(
      "2026-12-27T09:58:00Z",
      { template: "login_reminder", requestedBy: "a1" },
      {},
      [{ user_id: "u1", is_active: true }],
    );
    Object.assign(client, {
      auth: {
        admin: {
          getUserById: async () => ({
            data: { user: { last_sign_in_at: "2026-12-26T10:00:00Z" } },
            error: null,
          }),
        },
      },
    });
    await run();
    expect(sendEmail).not.toHaveBeenCalled();
    expect(rpc).toHaveBeenCalledWith("complete_notification_event", {
      target_event_id: "e1",
      target_provider_message_id: "not-sent:reminder-not-needed",
    });
  });
});
