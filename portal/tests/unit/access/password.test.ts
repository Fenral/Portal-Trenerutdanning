import { describe, expect, it } from "vitest";

import {
  MIN_PASSWORD_LENGTH,
  generateTemporaryPassword,
  validateNewPassword,
} from "@/features/access/accounts/password";

describe("generateTemporaryPassword", () => {
  it("lager tre grupper på fire tegn uten tegn som forveksles", () => {
    for (let run = 0; run < 200; run += 1) {
      expect(generateTemporaryPassword()).toMatch(
        /^[a-hjkmnp-z2-9]{4}-[a-hjkmnp-z2-9]{4}-[a-hjkmnp-z2-9]{4}$/,
      );
    }
  });

  it("gir et nytt passord hver gang", () => {
    const passwords = new Set(
      Array.from({ length: 500 }, () => generateTemporaryPassword()),
    );
    expect(passwords.size).toBe(500);
  });

  it("er langt nok til å godtas som passord", () => {
    expect(generateTemporaryPassword().length).toBeGreaterThanOrEqual(
      MIN_PASSWORD_LENGTH,
    );
  });
});

describe("validateNewPassword", () => {
  it("avviser for korte passord", () => {
    expect(
      validateNewPassword({ password: "kort", confirmation: "kort" }),
    ).toBe("too_short");
  });

  it("avviser når gjentakelsen ikke er lik", () => {
    expect(
      validateNewPassword({
        password: "en lang setning",
        confirmation: "en annen setning",
      }),
    ).toBe("mismatch");
  });

  it("avviser samme passord som engangspassordet", () => {
    expect(
      validateNewPassword({
        password: "abcd-efgh-jkmn",
        confirmation: "abcd-efgh-jkmn",
        currentPassword: "abcd-efgh-jkmn",
      }),
    ).toBe("same_as_temporary");
  });

  it("godtar et langt passord som er skrevet likt to ganger", () => {
    expect(
      validateNewPassword({
        password: "en lang setning jeg husker",
        confirmation: "en lang setning jeg husker",
      }),
    ).toBeNull();
  });
});
