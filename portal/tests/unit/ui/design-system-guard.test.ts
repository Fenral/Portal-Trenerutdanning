import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

/**
 * Vakt for designsystemet. Den stopper tre ting:
 *
 * 1. En side som bruker et token som ikke finnes. Nettleseren sier ikke fra,
 *    den faller bare tilbake til en annen farge eller størrelse.
 * 2. Nye verdier utenfor skalaen i tokens.css. Tallene i LIMITS er det som
 *    fantes 02.01.2027. De skal bare gå nedover: rydder du noe, senk tallet.
 *    Blir testen rød av noe du har laget, bruk et token i stedet.
 * 3. Sider som lager sine egne felt, tabeller, knapper og meldinger. Bruk
 *    komponentene i components/ui. Alle står på /design-system.
 */
const LIMITS = { fontSize: 49, spacing: 190, breakpoints: 28 };

/**
 * Sider som ennå ikke er flyttet, fordi innlogging og brukere bygges om i
 * januar 2027. Lista skal bare bli kortere. Nye filer skal aldri inn her.
 */
const NOT_MOVED = [
  "app/(admin)/admin/brukere/",
  "app/(admin)/admin/import/",
  "app/(admin)/admin/courses/new/",
  "app/(auth)/",
  "app/personvern/",
  "features/courses/CourseRunFields",
  "features/notifications/",
];

/** Kontroller med egen form: store svaralternativer og oppmøtebryteren. */
const OWN_CONTROLS = [
  "components/ui/Field.tsx",
  "app/student/quiz/[activityId]/page.",
  "app/teacher/attendance/attendance-choice.",
];

const SRC = join(process.cwd(), "src");
const files = readdirSync(SRC, { recursive: true, encoding: "utf8" }).map(
  (name) => join(SRC, name),
);
const read = (path: string) => readFileSync(path, "utf8");
const withoutComments = (css: string) => css.replace(/\/\*[\s\S]*?\*\//g, "");

const cssFiles = files.filter((file) => file.endsWith(".css"));
const pageCss = cssFiles
  .filter((file) => !/tokens\.css$|[\\/]theme[\\/]/.test(file))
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

  const pages = files
    .map((file) => ({ file, name: file.slice(SRC.length + 1) }))
    .filter(({ name }) => !NOT_MOVED.some((path) => name.startsWith(path)));
  const tsx = pages.filter(({ name }) => name.endsWith(".tsx"));
  const count = (pattern: RegExp, from = tsx) =>
    from
      .filter(({ file }) => pattern.test(read(file)))
      .map(({ name }) => name)
      .filter((name) => !OWN_CONTROLS.some((path) => name.startsWith(path)));

  it("har skjemafelt bare fra components/ui/Field", () => {
    expect(count(/<(input|select|textarea)\b(?![^>]*type="hidden")/)).toEqual(
      [],
    );
  });

  it("gir ikke skjemafelt eget utseende i stilarkene", () => {
    const styled = pages
      .filter(({ name }) => name.endsWith(".module.css"))
      .filter(({ name }) => !OWN_CONTROLS.some((path) => name.startsWith(path)))
      .filter(({ file }) =>
        [...withoutComments(read(file)).matchAll(/([^{}]+)\{([^{}]*)\}/g)].some(
          ([, selector, body]) =>
            /(?<![\w.-])(input|select|textarea)(?![\w-])[^\s,)]*\s*(,|$)/.test(
              selector.trim(),
            ) && /(^|[\s;])(border|background|color|font|padding)/.test(body),
        ),
      )
      .map(({ name }) => name);
    expect(styled).toEqual([]);
  });

  it("har tabeller og sammenslåtte deler bare med felles utseende", () => {
    expect(count(/<table\b(?![^>]*ds-table)/)).toEqual([]);
    expect(count(/nivaa-fold/)).toEqual([]);
  });

  it("viser meldinger bare med components/ui/Notice", () => {
    expect(count(/[sS]tyles\.(notice|error|success)\b/)).toEqual([]);
  });

  it("bruker ikke de gamle knappeklassene", () => {
    expect(count(/nivaa-button/)).toEqual([]);
  });
});
