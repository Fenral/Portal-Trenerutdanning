import { beforeEach, describe, expect, it, vi } from "vitest";

const navigation = vi.hoisted(() => ({
  notFound: vi.fn(() => {
    throw new Error("NEXT_NOT_FOUND");
  }),
  redirect: vi.fn(),
}));

const serverClient = vi.hoisted(() => ({
  create: vi.fn(),
}));

const adminClient = vi.hoisted(() => ({
  create: vi.fn(),
}));

const cookieStore = vi.hoisted(() => ({ set: vi.fn() }));

const environment = vi.hoisted(() => {
  const isE2ETestMode = vi.fn(() => false);
  return {
    isE2ETestMode,
    // Speiler den ekte implementasjonen i @/lib/supabase/environment.
    isDemoMode: vi.fn(
      () => isE2ETestMode() || process.env.DEMO_MODE === "true",
    ),
  };
});

vi.mock("next/navigation", () => navigation);
vi.mock("next/headers", () => ({ cookies: async () => cookieStore }));
vi.mock("@/lib/supabase/environment", () => environment);
vi.mock("@/lib/supabase/admin", () => ({
  createSupabaseAdminClient: adminClient.create,
}));
vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: serverClient.create,
}));

describe("test-login route in production mode", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.unstubAllEnvs();
    environment.isE2ETestMode.mockReturnValue(false);
  });

  it("returns the not-found path before reading the alias or session", async () => {
    const { GET } = await import("@/app/test-login/route");

    await expect(
      GET(new Request("https://portal.example/test-login?as=admin")),
    ).rejects.toThrow("NEXT_NOT_FOUND");
    expect(navigation.notFound).toHaveBeenCalledOnce();
    expect(serverClient.create).not.toHaveBeenCalled();
    expect(adminClient.create).not.toHaveBeenCalled();
  });

  it("signs allowlisted synthetic users in without a password in an explicit demo deployment", async () => {
    vi.stubEnv("DEMO_MODE", "true");
    const generateLink = vi.fn().mockResolvedValue({
      data: { properties: { hashed_token: "hashed-token" } },
      error: null,
    });
    adminClient.create.mockReturnValue({ auth: { admin: { generateLink } } });
    const verifyOtp = vi.fn().mockResolvedValue({ error: null });
    serverClient.create.mockResolvedValue({ auth: { verifyOtp } });
    const { GET } = await import("@/app/test-login/route");

    await GET(new Request("https://portal.example/test-login?as=admin"));

    expect(generateLink).toHaveBeenCalledWith({
      type: "magiclink",
      email: "admin.demo@nivaa.invalid",
    });
    expect(verifyOtp).toHaveBeenCalledWith({
      type: "magiclink",
      token_hash: "hashed-token",
    });
    expect(navigation.redirect).toHaveBeenCalledWith("/admin/courses");
  });

  it("returns not found when the link cannot be made", async () => {
    vi.stubEnv("DEMO_MODE", "true");
    const generateLink = vi
      .fn()
      .mockResolvedValue({ data: null, error: new Error("nope") });
    adminClient.create.mockReturnValue({ auth: { admin: { generateLink } } });
    const verifyOtp = vi.fn();
    serverClient.create.mockResolvedValue({ auth: { verifyOtp } });
    const { GET } = await import("@/app/test-login/route");

    await expect(
      GET(new Request("https://portal.example/test-login?as=admin")),
    ).rejects.toThrow("NEXT_NOT_FOUND");
    expect(verifyOtp).not.toHaveBeenCalled();
    expect(navigation.redirect).not.toHaveBeenCalled();
  });
});
