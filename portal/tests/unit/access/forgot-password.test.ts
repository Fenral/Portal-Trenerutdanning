import { beforeEach, describe, expect, it, vi } from "vitest";

const sendEmail = vi.hoisted(() => vi.fn());
vi.mock("@/features/notifications/smtp-transport", () => ({
  createNotificationTransportFromEnvironment: () => ({ sendEmail }),
}));
vi.mock("@/lib/supabase/environment", () => ({
  getApplicationUrl: () => "https://portal.example.invalid",
}));

import {
  resetMailText,
  sendPasswordReset,
} from "@/features/access/accounts/forgot-password";

function clientWith(account: unknown) {
  const calls: { table: string; method: string; args: unknown[] }[] = [];
  const from = (table: string) => {
    const query: Record<string, unknown> = {
      then: (resolve: (value: unknown) => void) => resolve({ error: null }),
    };
    for (const method of [
      "select",
      "eq",
      "is",
      "order",
      "limit",
      "delete",
      "insert",
    ]) {
      query[method] = (...args: unknown[]) => {
        calls.push({ table, method, args });
        return query;
      };
    }
    query.maybeSingle = async () => ({ data: account, error: null });
    return query;
  };
  return { client: { from } as never, calls };
}

describe("glemt passord", () => {
  beforeEach(() => sendEmail.mockReset());

  it("sender ingenting når e-posten ikke har en åpen innlogging", async () => {
    const { client, calls } = clientWith(null);

    expect(await sendPasswordReset(client, "ukjent@example.invalid")).toBe(
      false,
    );
    expect(sendEmail).not.toHaveBeenCalled();
    expect(calls.some((call) => call.method === "insert")).toBe(false);
    expect(calls).toContainEqual({
      table: "user_accounts",
      method: "eq",
      args: ["is_active", true],
    });
  });

  it("sender lenken til brukernavnet og lagrer bare en hash av koden", async () => {
    const { client, calls } = clientWith({
      user_id: "u1",
      profile_id: "p1",
      normalized_email: "kari@example.invalid",
      profiles: { display_name: "Kari Test" },
    });

    expect(await sendPasswordReset(client, "kari@example.invalid")).toBe(true);
    const mail = sendEmail.mock.calls[0][0];
    const code = /kode=([\w-]+)/.exec(mail.text)?.[1];
    expect(mail.to).toBe("kari@example.invalid");
    expect(code).toBeTruthy();

    const inserted = calls.find((call) => call.method === "insert")?.args[0];
    expect(JSON.stringify(inserted)).not.toContain(code);
    // Lenker fra utdanningsansvarlig blir stående.
    expect(calls).toContainEqual({
      table: "login_links",
      method: "eq",
      args: ["created_by", "p1"],
    });
  });

  it("sier at det gamle passordet gjelder til lenken er brukt", () => {
    expect(
      resetMailText(
        { displayName: "Kari", loginToken: "abc" },
        "https://portal.example.invalid/",
      ),
    ).toContain("https://portal.example.invalid/ny-tilgang?kode=abc");
  });
});
