import type { NextConfig } from "next";

const sensitivePageHeaders = [
  { key: "Cache-Control", value: "no-store" },
  { key: "Referrer-Policy", value: "no-referrer" },
];

/**
 * SIK-08. Verdiene er tilpasset det portalen faktisk gjør:
 * - `frame-ancestors 'none'` — ingen del av portalen skal kunne rammes inn.
 *   Dette er clickjacking-vernet, og det er derfor CSP-en finnes i det hele
 *   tatt.
 * - `img-src` og `media-src` tillater blob:/data: for opplastet media, og i
 *   tillegg Supabase-origin-en (utledet under): `/resources/[assetId]` svarer
 *   307 til en signert Storage-URL, og CSP kontrollerer også redirect-målet.
 *   Uten origin-en blokkeres signerte bilder (img-src) og video/VTT-tekstspor
 *   (media-src dekker video-, audio- og track-elementer). `connect-src`
 *   dekker ikke dette — den gjelder kun fetch/XHR/WebSocket.
 * - `frame-src` slipper gjennom de to videoleverandørene innholdsskjemaet
 *   allerede allowlister; uten dem ville fagvideoene blitt blokkert. I
 *   tillegg 'self' og Supabase-origin-en for PDF-forhåndsvisning av
 *   innleveringer (se `resourceFileHeaders`).
 * - `'unsafe-inline'` på script er nødvendig så lenge Next injiserer
 *   hydreringsdata inline. Det er en kjent begrensning, ikke et valg — en
 *   nonce-basert CSP krever middleware og bør tas som eget arbeid.
 */

/**
 * Én eksakt origin fra NEXT_PUBLIC_SUPABASE_URL — ikke wildcard, ikke
 * hardkodet prosjekt-ref. Mangler eller er variabelen ugyldig returneres null
 * og direktivene står uendret: config-en skal aldri kaste ved lasting (en
 * ugyldig config knekker dev-serveren for alle).
 */
function supabaseStorageOrigin(): string | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!url) return null;

  try {
    const parsed = new URL(url);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
      return null;
    }
    return parsed.origin;
  } catch {
    return null;
  }
}
// React i utviklingsmodus krever eval() for feilsøking, og HMR bruker
// WebSocket. Begge slippes gjennom KUN i dev — produksjon forblir streng.
const isDevelopment = process.env.NODE_ENV === "development";

const storageOrigin = supabaseStorageOrigin();
const storageSource = storageOrigin === null ? "" : ` ${storageOrigin}`;

function contentSecurityPolicyFor(frameAncestors: "'none'" | "'self'") {
  return [
    "default-src 'self'",
    "base-uri 'self'",
    "form-action 'self'",
    `frame-ancestors ${frameAncestors}`,
    "object-src 'none'",
    `script-src 'self' 'unsafe-inline'${isDevelopment ? " 'unsafe-eval'" : ""}`,
    "style-src 'self' 'unsafe-inline'",
    `img-src 'self' data: blob:${storageSource} https://tile.openstreetmap.org`,
    `media-src 'self' blob:${storageSource}`,
    "font-src 'self' data:",
    // 'self' pluss den ene Supabase-origin-en: innleveringer lastes opp rett
    // fra nettleseren til lagringen (filer opptil 1 GB kan ikke gå via
    // serveren). Aldri et supabase-wildcard: det ville vært en gratis
    // eksfiltreringskanal for et injisert inline-script (script-src har
    // 'unsafe-inline') mot et hvilket som helst angriperkontrollert prosjekt.
    // Kartsiden (/admin/kurssteder): kjøreruter fra OSRM og adresseoppslag i
    // OpenStreetMap, rett fra nettleseren. Kartflisene kommer under img-src.
    `connect-src 'self'${storageSource} https://router.project-osrm.org https://nominatim.openstreetmap.org${
      isDevelopment ? " ws://localhost:* ws://127.0.0.1:*" : ""
    }`,
    // 'self' og Supabase-origin-en: lærerens forhåndsvisning av innlevert PDF
    // rammer inn /resources/<id>, som svarer 307 til en signert Storage-URL.
    `frame-src 'self'${storageSource} https://www.youtube-nocookie.com https://ondemand.trackmangolf.com`,
  ].join("; ");
}

const contentSecurityPolicy = contentSecurityPolicyFor("'none'");

const roleSurfaceHeaders = [
  { key: "Content-Security-Policy", value: contentSecurityPolicy },
  { key: "X-Content-Type-Options", value: "nosniff" },
  {
    key: "Strict-Transport-Security",
    value: "max-age=31536000; includeSubDomains",
  },
  { key: "Referrer-Policy", value: "same-origin" },
  { key: "X-Frame-Options", value: "DENY" },
];

/**
 * /resources/<id> leverer filer, ikke sider. PDF-forhåndsvisningen rammer dem
 * inn fra portalen selv, så her gjelder `frame-ancestors 'self'` og
 * SAMEORIGIN i stedet for 'none'/DENY. Ingen annen origin kan ramme dem inn,
 * og resten av CSP-en er den samme.
 */
const resourceFileHeaders = [
  ...roleSurfaceHeaders.filter(
    (header) =>
      header.key !== "Content-Security-Policy" &&
      header.key !== "X-Frame-Options",
  ),
  {
    key: "Content-Security-Policy",
    value: contentSecurityPolicyFor("'self'"),
  },
  { key: "X-Frame-Options", value: "SAMEORIGIN" },
];

const nextConfig: NextConfig = {
  // Lenker sendt før 30.12.2026 brukte den gamle adressen.
  async redirects() {
    return [
      {
        source: "/veileder/:token",
        destination: "/kontaktperson/:token",
        permanent: false,
      },
    ];
  },
  // Ikke fortell hvilket rammeverk som kjører.
  poweredByHeader: false,
  // Utviklingsindikatoren («Rendering…») har role="status" og kolliderer med
  // portalens egne statusmeldinger, både for skjermlesere under utvikling og
  // for nettlesertestene. Gjelder kun `next dev`.
  devIndicators: false,
  // E2e kjører mot http://127.0.0.1:3100; uten denne blokkerer dev-serverens
  // cross-origin-vern klient-chunks (403) når serveren er startet med et
  // annet hostname, og hydrering uteblir. Gjelder kun `next dev`.
  allowedDevOrigins: ["127.0.0.1"],
  experimental: {
    serverActions: {
      // Checkin-importen lover opptil 10 MB (MAX_UPLOAD_BYTES); rammeverkets
      // default på 1 MB ville avvist filen FØR den vennlige feilmeldingen
      // kunne vises. 11 MB gir rom for multipart-overhead.
      bodySizeLimit: "11mb",
    },
  },
  async headers() {
    return [
      // Rammevern, CSP og HSTS på ALLE sider, også innlogging, personlig
      // lenke, passordbytte og personvern. Tidligere sto de bare på
      // rolleflatene, så /logg-inn kunne rammes inn (clickjacking).
      { source: "/:path*", headers: roleSurfaceHeaders },
      // Aktivering, callback og innloggingssidene: her settes passord. De får
      // i tillegg no-store og no-referrer, som vinner fordi de står sist.
      ...[
        "/activate",
        "/auth/callback",
        "/logg-inn",
        "/ny-tilgang",
        "/bytt-passord",
      ].map((source) => ({
        source,
        headers: [...roleSurfaceHeaders, ...sensitivePageHeaders],
      })),
      // Mentorens lenke uten innlogging: koden står i adressen, så siden
      // skal verken lagres, indekseres eller sendes videre som henviser.
      ...["/kontaktperson/:path*", "/veileder/:path*"].map((source) => ({
        source,
        headers: [
          ...roleSurfaceHeaders,
          ...sensitivePageHeaders,
          { key: "X-Robots-Tag", value: "noindex, nofollow, noarchive" },
        ],
      })),
      // Står sist, så den overstyrer rammevernet fra regelen for alle sider.
      { source: "/resources/:path*", headers: resourceFileHeaders },
    ];
  },
};

export default nextConfig;
