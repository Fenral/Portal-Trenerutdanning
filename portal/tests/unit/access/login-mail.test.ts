import { describe, expect, it } from "vitest";

import {
  isLoginMailConfigured,
  loginMailText,
} from "@/features/access/accounts/login-mail";

const credential = {
  profileId: "11111111-1111-4111-8111-111111111111",
  displayName: "Kari Testlærer",
  email: "kari@example.invalid",
  loginToken: "abc123",
  expiresAt: "2027-01-02T10:00:00.000Z",
  created: true,
};

describe("e-post med personlig lenke", () => {
  it("er av til vert, port og avsender er satt", () => {
    expect(isLoginMailConfigured({ NODE_ENV: "test" })).toBe(false);
    expect(
      isLoginMailConfigured({
        NODE_ENV: "test",
        SMTP_HOST: "smtp.example.invalid",
        SMTP_PORT: "465",
      }),
    ).toBe(false);
    expect(
      isLoginMailConfigured({
        NODE_ENV: "test",
        SMTP_HOST: "smtp.example.invalid",
        SMTP_PORT: "465",
        SMTP_FROM: "portal@example.invalid",
      }),
    ).toBe(true);
  });

  it("inneholder lenke, brukernavn og utløpsdato, men aldri noe passord", () => {
    const text = loginMailText(credential, "https://portal.example.invalid/");

    expect(text).toContain(
      "https://portal.example.invalid/ny-tilgang?kode=abc123",
    );
    expect(text).toContain("Brukernavnet ditt er kari@example.invalid.");
    expect(text).toContain("2. januar 2027");
    expect(text).toContain("https://portal.example.invalid/logg-inn");
    expect(text.toLowerCase()).not.toContain("passordet ditt er");
  });
});
