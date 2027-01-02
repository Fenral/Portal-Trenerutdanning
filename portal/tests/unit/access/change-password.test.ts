import { beforeEach, describe, expect, it, vi } from "vitest";

import { PRIVACY_VERSION } from "@/features/privacy/policy";

const state = vi.hoisted(() => ({
  metadata: {} as Record<string, unknown>,
  updatePassword: vi.fn(),
  recordPrivacyRead: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("404");
  },
  redirect: (path: string) => {
    throw new Error(path);
  },
}));
vi.mock("@/lib/supabase/environment", () => ({ isDemoMode: () => false }));
vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: async () => ({
    auth: {
      getUser: async () => ({
        data: { user: { id: "bruker", app_metadata: state.metadata } },
      }),
      updateUser: state.updatePassword,
    },
  }),
}));
vi.mock("@/lib/supabase/admin", () => ({
  createSupabaseAdminClient: () => ({
    auth: { admin: { updateUserById: async () => ({ error: null }) } },
  }),
}));
vi.mock("@/features/privacy/record", () => ({
  recordPrivacyRead: state.recordPrivacyRead,
}));
vi.mock("@/features/access/session", () => ({
  CHANGE_PASSWORD_PATH: "/bytt-passord",
  LOGIN_PATH: "/logg-inn",
  homePathForUser: async () => "/student",
}));

import { changePasswordAction } from "@/app/(auth)/bytt-passord/actions";

function form(extra: Record<string, string> = {}): FormData {
  const data = new FormData();
  const own = "en lang setning jeg husker";
  for (const [name, value] of Object.entries({
    password: own,
    confirmation: own,
    ...extra,
  })) {
    data.set(name, value);
  }
  return data;
}

describe("changePasswordAction og personvern", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    state.metadata = {};
    state.updatePassword.mockResolvedValue({ error: null });
    state.recordPrivacyRead.mockResolvedValue(true);
  });

  it("lager ikke passord før personvernerklæringen er lest", async () => {
    await expect(changePasswordAction(form())).rejects.toThrow(
      "/bytt-passord?feil=privacy",
    );
    expect(state.updatePassword).not.toHaveBeenCalled();
    expect(state.recordPrivacyRead).not.toHaveBeenCalled();
  });

  it("lagrer at den er lest sammen med passordet", async () => {
    await expect(changePasswordAction(form({ lest: "on" }))).rejects.toThrow(
      "/student",
    );
    expect(state.recordPrivacyRead).toHaveBeenCalledOnce();
  });

  it("spør ikke igjen når gjeldende versjon alt er lest", async () => {
    state.metadata = { privacy_accepted_version: PRIVACY_VERSION };
    await expect(changePasswordAction(form())).rejects.toThrow("/student");
    expect(state.recordPrivacyRead).not.toHaveBeenCalled();
  });
});
