import { describe, expect, it } from "vitest";

import { buildInvitationToken } from "@/features/access/invitations/token";
import {
  decisionLabel,
  looksLikeSupervisorToken,
  parseSupervisorInput,
  practiceStage,
  SUPERVISOR_LINK_DAYS,
  supervisorLinkExpiry,
  supervisorLinkUrl,
  supervisorMailText,
} from "@/features/practice/supervisor-link";

describe("mentorlenken", () => {
  it("godtar koden buildInvitationToken lager (256 bit) og ingenting annet", () => {
    const { rawToken } = buildInvitationToken();
    expect(looksLikeSupervisorToken(rawToken)).toBe(true);
    expect(looksLikeSupervisorToken("")).toBe(false);
    expect(looksLikeSupervisorToken("kort")).toBe(false);
    expect(looksLikeSupervisorToken(`${rawToken}x`)).toBe(false);
    expect(looksLikeSupervisorToken(`${rawToken.slice(1)}/`)).toBe(false);
  });

  it("varer 60 dager", () => {
    const now = new Date("2027-03-01T10:00:00Z");
    expect(SUPERVISOR_LINK_DAYS).toBe(60);
    expect(supervisorLinkExpiry(now).toISOString()).toBe(
      "2027-04-30T10:00:00.000Z",
    );
  });

  it("bygger lenken uten dobbel skråstrek", () => {
    expect(supervisorLinkUrl("https://portal.example/", "abc")).toBe(
      "https://portal.example/kontaktperson/abc",
    );
  });
});

describe("mentorens navn og e-post", () => {
  it("normaliserer mellomrom og store bokstaver", () => {
    expect(
      parseSupervisorInput({
        fullName: "  Kari   Nordmann ",
        email: " Kari@Klubb.NO ",
      }),
    ).toEqual({
      ok: true,
      value: { fullName: "Kari Nordmann", email: "kari@klubb.no" },
    });
  });

  it("avviser tomt navn og ugyldig e-post i samme runde", () => {
    const result = parseSupervisorInput({ fullName: "K", email: "kari" });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.errors.fullName).toBeDefined();
      expect(result.errors.email).toBeDefined();
    }
  });
});

describe("svaret på praksisen", () => {
  const decision = {
    approved: true,
    byMentor: true,
    name: "Kari Nordmann",
    comment: null,
    decidedAt: "2027-03-03T09:00:00Z",
  };

  it("sier hvem som svarte og når", () => {
    expect(decisionLabel(decision)).toBe(
      "Godkjent av kontaktperson Kari Nordmann, 3. mars 2027",
    );
    expect(
      decisionLabel({
        ...decision,
        approved: false,
        byMentor: false,
        name: "Admin Hansen",
      }),
    ).toBe("Ikke godkjent av Admin Hansen, 3. mars 2027");
    expect(decisionLabel({ ...decision, name: null })).toBe(
      "Godkjent, 3. mars 2027",
    );
  });

  it("vet hvor praksisen står", () => {
    const base = {
      submissionStatus: null,
      signoffPending: false,
      ready: false,
    };
    expect(practiceStage(base)).toBe("open");
    expect(practiceStage({ ...base, ready: true })).toBe("ready");
    expect(practiceStage({ ...base, signoffPending: true, ready: true })).toBe(
      "with_mentor",
    );
    const declined = { ...base, submissionStatus: "revision_required" };
    expect(practiceStage(declined)).toBe("declined");
    // Sendt på nytt etter et nei.
    expect(practiceStage({ ...declined, signoffPending: true })).toBe(
      "with_mentor",
    );
    expect(
      practiceStage({ ...base, submissionStatus: "approved_manual" }),
    ).toBe("approved");
    expect(practiceStage({ ...base, submissionStatus: "submitted" })).toBe(
      "waiting_admin",
    );
  });
});

describe("e-posten til mentoren", () => {
  const text = supervisorMailText({
    supervisorName: "Kari",
    studentName: "Ola Trener",
    url: "https://portal.example/kontaktperson/abc",
    expiresAt: "2027-03-31T10:00:00Z",
  });

  it("ber om svar på siden, med lenke og utløpsdato", () => {
    expect(text).toContain("«Jeg godkjenner» eller «Jeg godkjenner ikke»");
    expect(text).toContain("https://portal.example/kontaktperson/abc");
    expect(text).toContain("31. mars 2027");
    // Én lenke, som åpner siden. Ingen lenke som svarer i seg selv.
    expect(text.match(/https:/g)).toHaveLength(1);
  });

  it("har ikke kontaktinfoen til deltakeren", () => {
    expect(text).toContain("Ola Trener");
    expect(text).not.toMatch(/@/);
  });
});
