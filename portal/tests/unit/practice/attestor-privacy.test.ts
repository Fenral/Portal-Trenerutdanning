import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

/**
 * SIV-04: attestantdata er tredjeparts-PII. Den skal aldri kunne følge med ut
 * av portalen i en e-post eller en eksport. Dette er en strukturell regel, så
 * den håndheves strukturelt — ikke ved at noen husker det i en review.
 */
function sourceFilesIn(directory: string): string[] {
  const entries = readdirSync(directory);
  return entries.flatMap((entry) => {
    const full = join(directory, entry);
    if (statSync(full).isDirectory()) return sourceFilesIn(full);
    return full.endsWith(".ts") || full.endsWith(".tsx") ? [full] : [];
  });
}

const OUTBOUND_DIRECTORIES = [
  join(process.cwd(), "src", "features", "reporting"),
  join(process.cwd(), "src", "features", "notifications"),
];

describe("attestantdata forlater aldri portalen", () => {
  it("nevnes ikke i eksport- eller e-postbyggere", () => {
    const offenders: string[] = [];

    for (const directory of OUTBOUND_DIRECTORIES) {
      for (const file of sourceFilesIn(directory)) {
        const contents = readFileSync(file, "utf8");
        if (/practice_attestors|attestor/i.test(contents)) {
          offenders.push(file);
        }
      }
    }

    expect(offenders).toEqual([]);
  });

  it("dekker faktisk kataloger med innhold, så testen ikke er tom", () => {
    for (const directory of OUTBOUND_DIRECTORIES) {
      expect(sourceFilesIn(directory).length).toBeGreaterThan(0);
    }
  });
});
