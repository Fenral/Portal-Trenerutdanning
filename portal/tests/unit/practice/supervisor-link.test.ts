import { describe, expect, it } from "vitest";

import { buildInvitationToken } from "@/features/access/invitations/token";
import {
  confirmationBadge,
  confirmationScope,
  entriesAfterConfirmation,
  looksLikeSupervisorToken,
  parseSupervisorInput,
  SUPERVISOR_LINK_DAYS,
  supervisorLinkExpiry,
  supervisorLinkUrl,
  supervisorMailText,
} from "@/features/practice/supervisor-link";

describe("veilederlenken", () => {
  it("godtar koden buildInvitationToken lager (256 bit) og ingenting annet", () => {
    const { rawToken } = buildInvitationToken();
    expect(looksLikeSupervisorToken(rawToken)).toBe(true);
    expect(looksLikeSupervisorToken("")).toBe(false);
    expect(looksLikeSupervisorToken("kort")).toBe(false);
    expect(looksLikeSupervisorToken(`${rawToken}x`)).toBe(false);
    expect(looksLikeSupervisorToken(`${rawToken.slice(1)}/`)).toBe(false);
  });

  it("varer 30 dager", () => {
    const now = new Date("2027-03-01T10:00:00Z");
    expect(SUPERVISOR_LINK_DAYS).toBe(30);
    expect(supervisorLinkExpiry(now).toISOString()).toBe(
      "2027-03-31T10:00:00.000Z",
    );
  });

  it("bygger lenken uten dobbel skråstrek", () => {
    expect(supervisorLinkUrl("https://portal.example/", "abc")).toBe(
      "https://portal.example/veileder/abc",
    );
  });
});

describe("veilederens navn og e-post", () => {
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

describe("bekreftelsen", () => {
  const confirmation = {
    supervisorName: "Kari Nordmann",
    logConfirmed: true,
    sessionObserved: false,
    confirmedAt: "2027-03-03T09:00:00Z",
    confirmedEntryCount: 4,
  };

  it("lager merket med navn og dato", () => {
    expect(confirmationBadge(confirmation)).toBe(
      "Bekreftet av veileder Kari Nordmann, 3. mars 2027",
    );
  });

  it("sier hva som er bekreftet", () => {
    expect(confirmationScope(confirmation)).toBe("Praksisloggen");
    expect(
      confirmationScope({ logConfirmed: false, sessionObserved: true }),
    ).toBe("Den observerte økta");
    expect(
      confirmationScope({ logConfirmed: true, sessionObserved: true }),
    ).toBe("Praksisloggen og den observerte økta");
  });

  it("teller økter ført etter bekreftelsen", () => {
    expect(entriesAfterConfirmation(confirmation, 4)).toBe(0);
    expect(entriesAfterConfirmation(confirmation, 7)).toBe(3);
    expect(entriesAfterConfirmation(confirmation, 2)).toBe(0);
  });

  it("e-posten har lenken og utløpsdatoen, men ikke annet om deltakeren", () => {
    const text = supervisorMailText({
      supervisorName: "Kari",
      studentName: "Ola Trener",
      url: "https://portal.example/veileder/abc",
      expiresAt: "2027-03-31T10:00:00Z",
    });
    expect(text).toContain("https://portal.example/veileder/abc");
    expect(text).toContain("31. mars 2027");
    expect(text).toContain("Ola Trener");
    expect(text).not.toMatch(/@/);
  });
});
