import { describe, expect, it, vi } from "vitest";

import { hashInvitationToken } from "@/features/access/invitations/token";
import { attentionRow } from "@/features/notifications/attention";
import { processOutboxOnce } from "@/features/notifications/process-outbox";
import {
  renderAnnouncementEmail,
  renderEmail,
  renderWelcomeContactEmail,
  renderWelcomeEmail,
} from "@/features/notifications/templates";
import { supervisorMailText } from "@/features/practice/supervisor-link";

const NOW = new Date("2027-03-02T09:00:00Z");
const PORTAL = "https://portal.example.invalid";

type Counts = Readonly<{ enrollments: number; attendance: number }>;

/** Én hendelse i køen, og en database som svarer med det som står her. */
function setup(
  payload: Record<string, unknown>,
  options: Readonly<{
    mentorMail?: Record<string, unknown> | null;
    counts?: Counts;
    sendFails?: boolean;
  }> = {},
) {
  const rpc = vi.fn(async (name: string, _args?: Record<string, unknown>) => ({
    data:
      name === "claim_notification_events"
        ? [
            {
              id: "e1",
              event_type: "notification.email",
              attempts: 1,
              created_at: "2027-03-02T08:58:00Z",
              payload,
            },
          ]
        : name === "get_practice_mentor_mail"
          ? (options.mentorMail ?? null)
          : name === "fail_notification_event"
            ? "retry_scheduled"
            : null,
    error: null,
  }));
  const rows: Record<string, unknown> = {
    enrollments: { id: "en1", profile_id: "p1", course_run_id: "c1" },
    profiles: {
      display_name: "Liv Lærer",
      normalized_email: "liv@example.invalid",
    },
    course_runs: { title: "Trener 3 · 2026–2027" },
  };
  const from = (table: string) => {
    const result = {
      data: [],
      error: null,
      count:
        options.counts?.[
          table === "enrollments" ? "enrollments" : "attendance"
        ],
      single: async () => ({ data: rows[table], error: null }),
      eq: () => result,
    };
    return { select: () => result };
  };
  const sendEmail = vi.fn(async (_message: { to: string; text: string }) => {
    if (options.sendFails) throw new Error("SMTP_550");
    return { providerMessageId: "m1" };
  });
  const run = () =>
    processOutboxOnce({
      client: { rpc, from } as never,
      transport: { sendEmail, sendInvitation: vi.fn() },
      activationBaseUrl: `${PORTAL}/activate`,
      portalUrl: PORTAL,
      now: () => NOW,
    });
  return { rpc, run, sendEmail };
}

function sentText(sendEmail: ReturnType<typeof setup>["sendEmail"]): string {
  return sendEmail.mock.calls[0][0].text;
}

const MENTOR_MAIL = {
  supervisorName: "Mona Mentor",
  supervisorEmail: "mona@example.invalid",
  studentName: "Emil Berg",
  expiresAt: "2027-04-30T10:00:00Z",
};

describe("frist som er ute", () => {
  it("sier hvilken frist som gikk ut og når neste forsøk har frist", async () => {
    const { run, sendEmail } = setup({
      template: "deadline_passed",
      enrollmentId: "en1",
      detail: "Periodeplan",
      dueDate: "2027-03-01",
      nextDueDate: "2027-05-01",
      exhausted: false,
      path: "/student/assignments?kurs=c1",
    });
    await run();
    const text = sentText(sendEmail);
    expect(text).toContain(
      "fristen 1. mars 2027 i Trener 3 · 2026–2027 gikk ut",
    );
    expect(text).toContain("Det gjelder: Periodeplan.");
    expect(text).toContain("Du har et nytt forsøk. Ny frist: 1. mai 2027.");
    expect(text).toContain(`${PORTAL}/student/assignments?kurs=c1`);
    // Deltakeren kan slå av påminnelsene, også denne.
    expect(text).toContain(`${PORTAL}/student/hjelp#varsler`);
  });

  it("sier fra når alle forsøkene er brukt", async () => {
    const { run, sendEmail } = setup({
      template: "deadline_passed",
      enrollmentId: "en1",
      detail: "Praksis",
      dueDate: "2027-03-01",
      exhausted: true,
    });
    await run();
    expect(sentText(sendEmail)).toContain("Du har brukt alle forsøkene.");
  });
});

describe("praksisen til mentoren", () => {
  it("sender lenken og gjør den gyldig etterpå", async () => {
    const { run, rpc, sendEmail } = setup(
      { template: "mentor_signoff", linkId: "l1", enrollmentId: "en1" },
      { mentorMail: MENTOR_MAIL },
    );
    const result = await run();
    expect(result.delivered).toBe(1);
    const message = sendEmail.mock.calls[0][0];
    expect(message.to).toBe("mona@example.invalid");
    const token = /\/kontaktperson\/([A-Za-z0-9_-]{43})/.exec(
      message.text,
    )?.[1];
    expect(token).toBeDefined();
    expect(rpc).toHaveBeenCalledWith("mark_practice_link_emailed", {
      target_link_id: "l1",
      target_token_hash: hashInvitationToken(token ?? ""),
    });
  });

  it("lar lenken mentoren har stå når e-posten feiler, og prøver igjen", async () => {
    const { run, rpc } = setup(
      { template: "mentor_signoff", linkId: "l1", enrollmentId: "en1" },
      { mentorMail: MENTOR_MAIL, sendFails: true },
    );
    const result = await run();
    expect(result.retried).toBe(1);
    expect(rpc).not.toHaveBeenCalledWith(
      "mark_practice_link_emailed",
      expect.anything(),
    );
  });

  it("purrer med en ny lenke og sier at den gamle ikke virker", async () => {
    const { run, sendEmail } = setup(
      { template: "mentor_reminder", linkId: "l1", enrollmentId: "en1" },
      { mentorMail: MENTOR_MAIL },
    );
    await run();
    const text = sentText(sendEmail);
    expect(text).toContain("Emil Berg venter på svaret ditt.");
    expect(text).toContain(
      "Lenken du fikk i forrige e-post, virker ikke lenger.",
    );
  });

  it("purrer ikke en mentor som har svart", async () => {
    const { run, rpc, sendEmail } = setup(
      { template: "mentor_reminder", linkId: "l1", enrollmentId: "en1" },
      { mentorMail: null },
    );
    await run();
    expect(sendEmail).not.toHaveBeenCalled();
    expect(rpc).toHaveBeenCalledWith("complete_notification_event", {
      target_event_id: "e1",
      target_provider_message_id: "not-sent:reminder-not-needed",
    });
  });
});

describe("oppmøte som ikke er ført", () => {
  const payload = {
    template: "attendance_reminder",
    courseRunId: "c1",
    recipientProfileId: "larer",
    sessionId: "s1",
    detail: "Samling 2",
    dueDate: "2027-03-01",
    path: "/teacher/attendance?kurs=c1",
  };

  it("sier til kurslæreren hvilken samling det gjelder", async () => {
    const { run, sendEmail } = setup(payload, {
      counts: { enrollments: 12, attendance: 9 },
    });
    await run();
    const message = sendEmail.mock.calls[0][0];
    expect(message.to).toBe("liv@example.invalid");
    expect(message.text).toContain("Hei Liv,");
    expect(message.text).toContain("Samling 2 1. mars 2027");
    expect(message.text).toContain(`${PORTAL}/teacher/attendance?kurs=c1`);
    expect(message.text).not.toContain("Skru dem av");
  });

  it("sender ikke når oppmøtet er ført i mellomtiden", async () => {
    const { run, sendEmail } = setup(payload, {
      counts: { enrollments: 12, attendance: 12 },
    });
    await run();
    expect(sendEmail).not.toHaveBeenCalled();
  });
});

describe("én signatur", () => {
  it("avslutter all e-post likt", () => {
    const texts = [
      renderEmail("deadline_reminder", {
        firstName: "Kari",
        courseTitle: "Trener 2",
      }).text,
      renderAnnouncementEmail({
        firstName: "Kari",
        courseTitle: "Trener 2",
        title: "Ny tid",
        body: "",
        linkUrl: null,
        contactInfo: "liv@example.invalid",
        actionUrl: PORTAL,
      }).text,
      renderWelcomeEmail({
        firstName: "Kari",
        courseTitle: "Trener 2",
        portalUrl: PORTAL,
        login: null,
      }).text,
      renderWelcomeContactEmail({
        contactName: null,
        courseTitle: "Trener 2",
        participants: ["Kari"],
      }).text,
      supervisorMailText({
        supervisorName: "Mona",
        studentName: "Kari",
        url: PORTAL,
        expiresAt: "2027-04-30T10:00:00Z",
      }),
    ];
    for (const text of texts) {
      expect(text).toContain("Vennlig hilsen\nNorges Golfforbund");
      expect(text).not.toContain("Vennlig hilsen\nTrenerutdanning");
    }
  });
});

describe("radene under Krever handling", () => {
  const base = {
    courseRunId: "c1",
    courseTitle: "Trener 1 · Fana GK",
    enrollmentId: null,
    participantName: null,
    count: 3,
  };

  it("fører mentor som ikke svarer rett til praksisen", () => {
    expect(
      attentionRow({
        ...base,
        kind: "mentor_silent",
        enrollmentId: "en1",
        participantName: "Emil Berg",
        count: 1,
      }),
    ).toEqual({
      label: "Kontaktperson svarer ikke, Emil Berg",
      href: "/admin/courses/c1/praksis/en1",
      count: null,
    });
  });

  it("viser antall der flere deltakere ligger bak raden", () => {
    expect(attentionRow({ ...base, kind: "never_signed_in" })).toEqual({
      label: "Aldri logget inn, Trener 1 · Fana GK",
      href: "/admin/courses/c1",
      count: 3,
    });
    expect(attentionRow({ ...base, kind: "low_attendance" }).count).toBe(3);
    expect(attentionRow({ ...base, kind: "no_teacher" }).count).toBeNull();
  });
});
