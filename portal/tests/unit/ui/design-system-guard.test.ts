import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

/**
 * Vakt for designsystemet. Den stopper to ting:
 *
 * 1. En side som bruker et token som ikke finnes. Nettleseren sier ikke fra,
 *    den faller bare tilbake til en annen farge eller størrelse.
 * 2. Nye verdier utenfor skalaen i tokens.css. Tallene i LIMITS er det som
 *    fantes 02.01.2027. De skal bare gå nedover: rydder du noe, senk tallet.
 *    Blir testen rød av noe du har laget, bruk et token i stedet.
 */
const LIMITS = { fontSize: 59, spacing: 230, breakpoints: 28 };

const SRC = join(process.cwd(), "src");
const files = readdirSync(SRC, { recursive: true, encoding: "utf8" }).map(
  (name) => join(SRC, name),
);
const read = (path: string) => readFileSync(path, "utf8");
const withoutComments = (css: string) => css.replace(/\/\*[\s\S]*?\*\//g, "");

const cssFiles = files.filter((file) => file.endsWith(".css"));
const pageCss = cssFiles
  .filter((file) => !file.endsWith("tokens.css"))
  .map((file) => withoutComments(read(file)));

function values(property: string): string[] {
  const pattern = new RegExp(`(?<![\\w-])(?:${property}):\\s*([^;}]+)`, "g");
  return pageCss.flatMap((css) =>
    [...css.matchAll(pattern)].map((match) => match[1].trim()),
  );
}

describe("designsystemet", () => {
  it("bruker bare tokens som finnes", () => {
    const defined = new Set(
      cssFiles.flatMap((file) =>
        [...withoutComments(read(file)).matchAll(/(--nivaa-[\w-]+)\s*:/g)].map(
          (match) => match[1],
        ),
      ),
    );
    const missing = files
      .filter((file) => /\.(css|tsx?)$/.test(file))
      .flatMap((file) =>
        [...read(file).matchAll(/var\(\s*(--nivaa-[\w-]+)/g)]
          .filter((match) => !defined.has(match[1]))
          .map((match) => `${file.slice(SRC.length + 1)}: ${match[1]}`),
      );
    expect(missing).toEqual([]);
  });

  it("har ingen hardkodede farger i stilarkene", () => {
    const hex = pageCss.flatMap((css) => css.match(/#[0-9a-f]{3,8}\b/gi) ?? []);
    expect(hex).toEqual([]);
  });

  it("får ikke flere skriftstørrelser utenfor skalaen", () => {
    const outside = values("font-size").filter(
      (value) => !/^(var\(--nivaa-|inherit)|cqw/.test(value),
    );
    expect(outside.length).toBeLessThanOrEqual(LIMITS.fontSize);
  });

  it("får ikke flere avstander utenfor skalaen", () => {
    const outside = values(
      "gap|row-gap|column-gap|padding[\\w-]*|margin[\\w-]*",
    ).filter((value) => /(?<![\w-])\d*\.?\d+(rem|px)/.test(value));
    expect(outside.length).toBeLessThanOrEqual(LIMITS.spacing);
  });

  it("får ikke flere bruddpunkter", () => {
    const breakpoints = new Set(
      pageCss.flatMap((css) =>
        [...css.matchAll(/@media[^{]+/g)].flatMap(
          (match) =>
            match[0].match(
              /(?:max|min)-width:\s*[\d.]+(?:rem|px)|width\s*<=\s*[\d.]+rem/g,
            ) ?? [],
        ),
      ),
    );
    expect(breakpoints.size).toBeLessThanOrEqual(LIMITS.breakpoints);
  });
});
