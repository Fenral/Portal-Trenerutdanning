import type { MetadataRoute } from "next";

import { BRAND_NAME } from "@/lib/brand";

/**
 * «Legg til på hjemskjermen»: portalen åpnes som en egen app på telefonen,
 * uten nettleserlinjen. Startsiden sender hver rolle til sin egen forside.
 */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: `${BRAND_NAME} – Norges Golfforbund`,
    short_name: BRAND_NAME,
    description: "Læringsportal for trenerutdanningen i norsk golf.",
    lang: "nb",
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: "#ffffff",
    theme_color: "#10332a",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
      {
        src: "/icon-maskable-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
  };
}
