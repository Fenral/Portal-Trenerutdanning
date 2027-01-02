import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

/**
 * UU-04 / WCAG 1.4.11 Non-text Contrast.
 *
 * Kanten på et skjemafelt er det eneste som forteller hvor feltet er. Kravet
 * er 3:1 mot bakgrunnen den tegnes på. Dette er en test og ikke bare en
 * kommentar i tokens.css, fordi et tall i en kommentar ikke stopper noen fra
 * å lysne tokenet et halvår fra nå.
 */

// Vitest kjører fra portal/, som er prosjektroten for testene.
const tokens = readFileSync(
  join(process.cwd(), "src/components/ui/tokens.css"),
  "utf8",
);

const theme = readFileSync(
  join(process.cwd(), "src/components/ui/theme/trener.css"),
  "utf8",
);

/** Portalens token peker som regel videre til en farge i temaet. */
function tokenValue(name: string): string {
  const match = new RegExp(
    `--${name}:\\s*(?:(#[0-9a-fA-F]{6})|var\\(--([\\w-]+)\\))`,
  ).exec(name.startsWith("ds-") ? theme : tokens);
  if (!match) throw new Error(`Fant ikke token --${name}`);
  return match[1] ?? tokenValue(match[2]);
}

function relativeLuminance(hex: string): number {
  const channel = (value: number) => {
    const c = value / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  const r = Number.parseInt(hex.slice(1, 3), 16);
  const g = Number.parseInt(hex.slice(3, 5), 16);
  const b = Number.parseInt(hex.slice(5, 7), 16);
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
}

function contrast(a: string, b: string): number {
  const la = relativeLuminance(a);
  const lb = relativeLuminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

describe("UU-04: kontrast på kontrollkanter", () => {
  const backgrounds = ["nivaa-surface", "nivaa-canvas", "nivaa-surface-subtle"];

  it.each(backgrounds)(
    "kontrollkanten har minst 3:1 mot --%s",
    (background) => {
      const ratio = contrast(
        tokenValue("nivaa-border-control"),
        tokenValue(background),
      );
      expect(ratio).toBeGreaterThanOrEqual(3);
    },
  );

  it("dokumenterer hvorfor den dekorative kanten ikke duger", () => {
    // Regresjonsvakt: hvis noen «forenkler» ved å peke kontrollene tilbake på
    // --nivaa-border-strong, skal denne testen minne om hvorfor det er feil.
    const ratio = contrast(
      tokenValue("nivaa-border-strong"),
      tokenValue("nivaa-surface"),
    );
    expect(ratio).toBeLessThan(3);
  });
});
