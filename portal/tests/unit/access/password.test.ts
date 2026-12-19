import { describe, expect, it } from "vitest";

import { validateNewPassword } from "@/features/access/accounts/password";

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

  it("avviser samme passord som det nåværende", () => {
    expect(
      validateNewPassword({
        password: "abcd-efgh-jkmn",
        confirmation: "abcd-efgh-jkmn",
        currentPassword: "abcd-efgh-jkmn",
      }),
    ).toBe("same_as_current");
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
