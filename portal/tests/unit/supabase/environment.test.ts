import { afterEach, describe, expect, it, vi } from "vitest";

import {
  assertDemoModeTarget,
  isE2ETestMode,
} from "@/lib/supabase/environment";

describe("E2E environment guard", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("can be enabled outside production", () => {
    vi.stubEnv("NODE_ENV", "test");
    vi.stubEnv("E2E_TEST_MODE", "true");

    expect(isE2ETestMode()).toBe(true);
  });

  it("stays disabled in production even if the flag is set", () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("E2E_TEST_MODE", "true");

    expect(isE2ETestMode()).toBe(false);
  });
});

describe("Demo-modus mot ikke-allowlistet prosjekt", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("kaster når DEMO_MODE er på mot en Supabase-ref som ikke er allowlistet", () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("DEMO_MODE", "true");
    vi.stubEnv(
      "NEXT_PUBLIC_SUPABASE_URL",
      "https://produksjonsref.supabase.co",
    );

    expect(() => assertDemoModeTarget()).toThrowError(/DEMO_MODE/);
  });

  it("tillater demo-modus mot den allowlistede demo-referansen", () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("DEMO_MODE", "true");
    vi.stubEnv(
      "NEXT_PUBLIC_SUPABASE_URL",
      "https://oodtupnybrareimlzwgd.supabase.co",
    );

    expect(() => assertDemoModeTarget()).not.toThrow();
  });

  it("tillater lokal utvikling mot localhost", () => {
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("DEMO_MODE", "true");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "http://127.0.0.1:54321");

    expect(() => assertDemoModeTarget()).not.toThrow();
  });

  it("rører ikke oppsett der demo-modus er av", () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("DEMO_MODE", "false");
    vi.stubEnv("E2E_TEST_MODE", "false");
    vi.stubEnv(
      "NEXT_PUBLIC_SUPABASE_URL",
      "https://produksjonsref.supabase.co",
    );

    expect(() => assertDemoModeTarget()).not.toThrow();
  });
});

describe("Demo-guard mot verter som bare ligner (SOL #6)", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  function withDemoUrl(url: string) {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("DEMO_MODE", "true");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", url);
  }

  it("avviser et domene som bare har demo-refen som prefiks", () => {
    withDemoUrl("https://oodtupnybrareimlzwgd.supabase.co.angriper.no");
    expect(() => assertDemoModeTarget()).toThrowError(/DEMO_MODE/);
  });

  it("avviser en vert som bare begynner med localhost", () => {
    withDemoUrl("https://localhost.angriper.no");
    expect(() => assertDemoModeTarget()).toThrowError(/DEMO_MODE/);
  });

  it("avviser userinfo som skjuler den virkelige verten", () => {
    withDemoUrl("https://oodtupnybrareimlzwgd.supabase.co@angriper.no");
    expect(() => assertDemoModeTarget()).toThrowError(/DEMO_MODE/);
  });

  it("avviser en URL som ikke lar seg parse", () => {
    withDemoUrl("ikke-en-url");
    expect(() => assertDemoModeTarget()).toThrowError(/DEMO_MODE/);
  });

  it("avviser andre protokoller enn http og https", () => {
    withDemoUrl("ftp://oodtupnybrareimlzwgd.supabase.co");
    expect(() => assertDemoModeTarget()).toThrowError(/DEMO_MODE/);
  });

  it("godtar demo-referansen på nøyaktig riktig vert", () => {
    withDemoUrl("https://oodtupnybrareimlzwgd.supabase.co");
    expect(() => assertDemoModeTarget()).not.toThrow();
  });

  it("godtar localhost med port", () => {
    withDemoUrl("http://127.0.0.1:54321");
    expect(() => assertDemoModeTarget()).not.toThrow();
  });
});
