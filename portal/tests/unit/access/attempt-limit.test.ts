import { describe, expect, it, vi } from "vitest";

vi.mock("next/headers", () => ({ headers: vi.fn() }));
vi.mock("@/lib/supabase/admin", () => ({ createSupabaseAdminClient: vi.fn() }));

import { attemptKey, clientIpFrom } from "@/features/access/attempt-limit";

describe("attempt limit keys", () => {
  it("hashes the value and ignores case and spaces", () => {
    const key = attemptKey("innlogging:konto", " Ola@Klubb.no ");
    expect(key).toBe(attemptKey("innlogging:konto", "ola@klubb.no"));
    expect(key).not.toContain("ola");
    expect(key.startsWith("innlogging:konto:")).toBe(true);
  });

  it("uses the first forwarded address, then x-real-ip", () => {
    expect(
      clientIpFrom(new Headers({ "x-forwarded-for": "1.2.3.4, 10.0.0.1" })),
    ).toBe("1.2.3.4");
    expect(clientIpFrom(new Headers({ "x-real-ip": "5.6.7.8" }))).toBe(
      "5.6.7.8",
    );
    expect(clientIpFrom(new Headers())).toBe("ukjent");
  });
});
