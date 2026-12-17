import type { Metadata } from "next";
import { Manrope } from "next/font/google";
import type { ReactNode } from "react";

import "@/components/ui/tokens.css";
import "./globals.css";
import "@/components/ui/ui.css";
import { BRAND_NAME } from "@/lib/brand";

const manrope = Manrope({
  display: "swap",
  subsets: ["latin"],
  variable: "--font-manrope",
});

export const metadata: Metadata = {
  title: {
    // Sidene setter selv «Formål · Trenerutdanning» via pageTitle(), så malen
    // legger ikke på merkenavnet en gang til.
    default: `${BRAND_NAME} · trenerutdanning i norsk golf`,
    template: "%s",
  },
  description: "Læringsportal for trenerutdanningen i norsk golf.",
};

export default function RootLayout({
  children,
}: Readonly<{ children: ReactNode }>) {
  return (
    <html className={manrope.variable} data-scroll-behavior="smooth" lang="nb">
      <body>
        <a className="nivaa-skip-link" href="#main-content">
          Hopp til hovedinnhold
        </a>
        {children}
      </body>
    </html>
  );
}
