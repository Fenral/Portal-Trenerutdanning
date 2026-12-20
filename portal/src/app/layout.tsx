import type { Metadata, Viewport } from "next";
import { Titillium_Web } from "next/font/google";
import type { ReactNode } from "react";

import "@/components/ui/tokens.css";
import "./globals.css";
import "@/components/ui/ui.css";
import { BRAND_NAME } from "@/lib/brand";

const titillium = Titillium_Web({
  display: "swap",
  subsets: ["latin"],
  weight: ["400", "600", "700"],
  variable: "--font-titillium",
});

export const metadata: Metadata = {
  title: {
    // Sidene setter selv «Formål · Trenerutdanning» via pageTitle(), så malen
    // legger ikke på merkenavnet en gang til.
    default: `${BRAND_NAME} · trenerutdanning i norsk golf`,
    template: "%s",
  },
  description: "Læringsportal for trenerutdanningen i norsk golf.",
  // Ikon og navn når portalen legges til på hjemskjermen (iPhone leser ikke
  // ikonene fra manifestet).
  appleWebApp: { capable: true, title: BRAND_NAME },
  icons: { apple: "/apple-touch-icon.png" },
};

// «cover» gjør safe-area-variablene virksomme, slik at fanelinjen nederst på
// mobil holder seg over hjemindikatoren.
export const viewport: Viewport = {
  viewportFit: "cover",
};

export default function RootLayout({
  children,
}: Readonly<{ children: ReactNode }>) {
  return (
    <html
      className={titillium.variable}
      data-scroll-behavior="smooth"
      lang="nb"
    >
      <body>
        <a className="nivaa-skip-link" href="#main-content">
          Hopp til hovedinnhold
        </a>
        {children}
      </body>
    </html>
  );
}
