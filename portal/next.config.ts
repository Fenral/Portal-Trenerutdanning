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
 *   allerede allowlister; uten dem ville fagvideoene blitt blokkert.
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

const contentSecurityPolicy = [
  "default-src 'self'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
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
  "frame-src https://www.youtube-nocookie.com https://ondemand.trackmangolf.com",
].join("; ");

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

const nextConfig: NextConfig = {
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
      { source: "/student", headers: roleSurfaceHeaders },
      { source: "/student/:path*", headers: roleSurfaceHeaders },
      { source: "/teacher", headers: roleSurfaceHeaders },
      { source: "/teacher/:path*", headers: roleSurfaceHeaders },
      { source: "/admin", headers: roleSurfaceHeaders },
      { source: "/admin/:path*", headers: roleSurfaceHeaders },
      { source: "/editor", headers: roleSurfaceHeaders },
      { source: "/editor/:path*", headers: roleSurfaceHeaders },
      // Aktivering og callback er de mest utsatte sidene vi har: her setter
      // brukeren passord. De fikk tidligere bare no-store og no-referrer, og
      // manglet dermed rammevernet resten av portalen har. no-referrer og
      // no-store beholdes og vinner, siden de står sist.
      {
        source: "/activate",
        headers: [...roleSurfaceHeaders, ...sensitivePageHeaders],
      },
      {
        source: "/auth/callback",
        headers: [...roleSurfaceHeaders, ...sensitivePageHeaders],
      },
      // Rollevelgeren på roten skal heller ikke kunne rammes inn.
      { source: "/", headers: roleSurfaceHeaders },
    ];
  },
};

export default nextConfig;
