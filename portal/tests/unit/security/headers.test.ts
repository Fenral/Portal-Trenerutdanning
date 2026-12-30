import { afterEach, describe, expect, it, vi } from "vitest";

import nextConfig from "../../../next.config";

/**
 * SIK-08: de tre rollflatene skal serveres med CSP (inkludert
 * frame-ancestors), X-Content-Type-Options og HSTS. Testen leser den faktiske
 * konfigurasjonen, ikke en kopi av forventningen.
 */
async function headersFor(path: string): Promise<Map<string, string>> {
  const rules = await nextConfig.headers!();
  const found = new Map<string, string>();

  for (const rule of rules) {
    const pattern = rule.source
      .replace(/\/:path\*$/, "(?:/.*)?")
      .replace(/\/$/, "");
    if (new RegExp(`^${pattern}$`).test(path)) {
      for (const header of rule.headers) found.set(header.key, header.value);
    }
  }

  return found;
}

describe("SIK-08: sikkerhetsheadere på rollflatene", () => {
  for (const path of [
    "/student",
    "/teacher",
    "/admin",
    "/logg-inn",
    "/ny-tilgang",
    "/bytt-passord",
    "/personvern",
  ]) {
    it(`${path} har CSP med frame-ancestors, nosniff og HSTS`, async () => {
      const headers = await headersFor(path);

      const csp = headers.get("Content-Security-Policy");
      expect(csp, `${path} mangler CSP`).toBeDefined();
      expect(csp).toContain("frame-ancestors");
      expect(headers.get("X-Content-Type-Options")).toBe("nosniff");
      expect(headers.get("Strict-Transport-Security")).toContain("max-age=");
    });

    it(`${path} arver også dypere ruter`, async () => {
      const headers = await headersFor(`${path}/noe/dypere`);
      expect(headers.get("X-Content-Type-Options")).toBe("nosniff");
    });
  }
});

/**
 * /resources/[assetId] svarer 307 til en signert Supabase Storage-URL, og CSP
 * kontrollerer også redirect-målet. img-src (signerte bilder) og media-src
 * (video + VTT-tekstspor) må derfor tillate Supabase-origin-en — utledet fra
 * NEXT_PUBLIC_SUPABASE_URL, aldri hardkodet. Config-en leses på nytt per test
 * fordi CSP-strengen bygges ved modul-lasting.
 */
async function cspWithEnv(url: string | undefined): Promise<string> {
  vi.resetModules();
  if (url === undefined) {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "");
    delete process.env.NEXT_PUBLIC_SUPABASE_URL;
  } else {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", url);
  }

  const { default: config } = await import("../../../next.config");
  const rules = await config.headers!();
  const rule = rules.find((r) => r.source === "/:path*");
  const header = rule?.headers.find((h) => h.key === "Content-Security-Policy");

  expect(header, "CSP mangler for /:path*").toBeDefined();
  return header!.value;
}

function directive(csp: string, name: string): string {
  const found = csp
    .split(";")
    .map((part) => part.trim())
    .find((part) => part.startsWith(`${name} `) || part === name);

  expect(found, `${name} mangler i CSP`).toBeDefined();
  return found!;
}

describe("CSP: signert Supabase-media etter /resources-redirect", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  it("img-src og media-src tillater origin-en fra NEXT_PUBLIC_SUPABASE_URL", async () => {
    const csp = await cspWithEnv("https://demo.supabase.co");

    expect(directive(csp, "img-src")).toBe(
      "img-src 'self' data: blob: https://demo.supabase.co https://tile.openstreetmap.org",
    );
    expect(directive(csp, "media-src")).toBe(
      "media-src 'self' blob: https://demo.supabase.co",
    );
  });

  it("bruker origin, ikke hele URL-en, også for lokal Supabase med port", async () => {
    const csp = await cspWithEnv("http://127.0.0.1:54321/whatever?x=1");

    expect(directive(csp, "img-src")).toContain("http://127.0.0.1:54321");
    expect(directive(csp, "media-src")).toContain("http://127.0.0.1:54321");
    expect(directive(csp, "media-src")).not.toContain("/whatever");
  });

  it("åpner ikke andre direktiver, og strammer ikke inn eksisterende vern", async () => {
    const csp = await cspWithEnv("https://demo.supabase.co");

    expect(directive(csp, "frame-ancestors")).toBe("frame-ancestors 'none'");
    expect(directive(csp, "object-src")).toBe("object-src 'none'");
    expect(directive(csp, "default-src")).toBe("default-src 'self'");
    expect(directive(csp, "form-action")).toBe("form-action 'self'");
    expect(directive(csp, "script-src")).not.toContain("supabase");
    expect(directive(csp, "style-src")).not.toContain("supabase");
    expect(directive(csp, "font-src")).not.toContain("supabase");
  });

  /**
   * Lærerens PDF-forhåndsvisning rammer inn /resources/<id>, som svarer 307
   * til den signerte Storage-URL-en. frame-src må derfor tillate 'self' og
   * den eksakte origin-en — og ingenting mer enn de to videoleverandørene.
   */
  it("frame-src tillater 'self' og kun den eksakte Supabase-origin-en", async () => {
    const csp = await cspWithEnv("https://demo.supabase.co");

    expect(directive(csp, "frame-src")).toBe(
      "frame-src 'self' https://demo.supabase.co https://www.youtube-nocookie.com https://ondemand.trackmangolf.com",
    );
  });

  /**
   * connect-src var en gang `'self' https://*.supabase.co https://*.supabase.in`:
   * sammen med `'unsafe-inline'` på script-src var det gratis eksfiltrering
   * til et hvilket som helst angriperkontrollert prosjekt. Nå slippes bare
   * den ene origin-en portalen selv bruker gjennom, fordi innleveringer
   * lastes opp rett fra nettleseren til lagringen.
   */
  it("connect-src er 'self' og kun den eksakte Supabase-origin-en", async () => {
    const csp = await cspWithEnv("https://demo.supabase.co");

    expect(directive(csp, "connect-src")).toBe(
      "connect-src 'self' https://demo.supabase.co https://router.project-osrm.org https://nominatim.openstreetmap.org",
    );
  });

  it("ingen host-wildcard noe sted i CSP-en", async () => {
    const csp = await cspWithEnv("https://demo.supabase.co");

    expect(csp).not.toContain("*.");
  });

  it("manglende eller ugyldig variabel gir uendret CSP uten å kaste", async () => {
    for (const value of [undefined, "ikke-en-url", "ftp://x.supabase.co"]) {
      const csp = await cspWithEnv(value);

      expect(directive(csp, "img-src")).toBe(
        "img-src 'self' data: blob: https://tile.openstreetmap.org",
      );
      expect(directive(csp, "media-src")).toBe("media-src 'self' blob:");
      expect(directive(csp, "frame-src")).toBe(
        "frame-src 'self' https://www.youtube-nocookie.com https://ondemand.trackmangolf.com",
      );
    }
  });
});

/**
 * /resources/<id> leverer filer som PDF-forhåndsvisningen rammer inn fra
 * portalen selv. Der — og bare der — er rammevernet 'self'/SAMEORIGIN i
 * stedet for 'none'/DENY. Resten av CSP-en skal være identisk.
 */
describe("Rammevern for /resources", () => {
  it("lar bare portalen selv ramme inn filruten", async () => {
    const headers = await headersFor("/resources/asset-1");
    const csp = headers.get("Content-Security-Policy")!;

    expect(directive(csp, "frame-ancestors")).toBe("frame-ancestors 'self'");
    expect(headers.get("X-Frame-Options")).toBe("SAMEORIGIN");
    expect(directive(csp, "object-src")).toBe("object-src 'none'");
    expect(headers.get("X-Content-Type-Options")).toBe("nosniff");
  });

  it("er ellers lik CSP-en for sidene", async () => {
    const page = (await headersFor("/teacher")).get("Content-Security-Policy")!;
    const file = (await headersFor("/resources/asset-1")).get(
      "Content-Security-Policy",
    )!;

    expect(
      file.replace("frame-ancestors 'self'", "frame-ancestors 'none'"),
    ).toBe(page);
  });

  it("sidene beholder 'none' og DENY", async () => {
    for (const path of ["/teacher", "/teacher/assignments/x", "/logg-inn"]) {
      const headers = await headersFor(path);
      expect(
        directive(headers.get("Content-Security-Policy")!, "frame-ancestors"),
      ).toBe("frame-ancestors 'none'");
      expect(headers.get("X-Frame-Options")).toBe("DENY");
    }
  });
});

describe("mentorsiden uten innlogging", () => {
  it("/kontaktperson/<kode> er rammebeskyttet, no-store, no-referrer og noindex", async () => {
    const headers = await headersFor("/kontaktperson/abc");
    expect(headers.get("Content-Security-Policy")).toContain(
      "frame-ancestors 'none'",
    );
    expect(headers.get("X-Frame-Options")).toBe("DENY");
    expect(headers.get("Cache-Control")).toBe("no-store");
    expect(headers.get("Referrer-Policy")).toBe("no-referrer");
    expect(headers.get("X-Robots-Tag")).toContain("noindex");
  });
});
