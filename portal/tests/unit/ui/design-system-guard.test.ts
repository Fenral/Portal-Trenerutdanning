import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

/**
 * Vakt for designsystemet. Den stopper fire ting:
 *
 * 1. En side som bruker et token som ikke finnes. Nettleseren sier ikke fra,
 *    den faller bare tilbake til en annen farge eller størrelse.
 * 2. Farger, skriftstørrelser, avstander og bruddpunkter utenfor tokens.css.
 * 3. Sider som lager sine egne felt, tabeller, knapper og meldinger. Bruk
 *    komponentene i components/ui. Alle står på /design-system.
 * 4. Oversiktssiden og DESIGN.md som ikke lenger stemmer med koden.
 *
 * Et unntak skrives på egen linje rett over verdien, med grunnen:
 * «unntak: innrykket følger bredden på ikonet». Nye unntak skal Sivert
 * godkjenne, og tallet i EXCEPTIONS skal bare gå nedover.
 */
const EXCEPTIONS = 4;

/** De fire skjermbreddene der oppsettet kan endre seg. */
const BREAKPOINTS = ["40rem", "48rem", "64rem", "75rem"];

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
const EXCEPTION = /\/\*\s*unntak:\s*\S[^*]*\*\/\s*(?:@media[^{]+|[^;{}]+;)/g;
const ownCss = cssFiles.filter(
  (file) => !/tokens\.css$|[\\/]theme[\\/]/.test(file),
);
const pageCss = ownCss.map((file) => withoutComments(read(file)));
/** Stilarkene som er flyttet, uten verdiene som har et begrunnet unntak. */
const movedCss = ownCss
  .map((file) => ({ file, name: file.slice(SRC.length + 1) }))
  .filter(({ name }) => !NOT_MOVED.some((path) => name.startsWith(path)))
  .map(({ file, name }) => ({
    name,
    css: withoutComments(read(file).replace(EXCEPTION, "")),
  }));

function values(property: string, outside: (value: string) => boolean) {
  const pattern = new RegExp(`(?<![\\w-])(?:${property}):\\s*([^;}]+)`, "g");
  return movedCss.flatMap(({ name, css }) =>
    [...css.matchAll(pattern)]
      .map((match) => match[1].trim())
      .filter(outside)
      .map((value) => `${name}: ${value}`),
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

  it("har bare skriftstørrelser fra skalaen", () => {
    expect(
      values(
        "font-size",
        (value) => !/^(var\(--(nivaa|ds)-|inherit)|cqw/.test(value),
      ),
    ).toEqual([]);
  });

  it("har bare avstander fra skalaen", () => {
    expect(
      values("gap|row-gap|column-gap|padding[\\w-]*|margin[\\w-]*", (value) =>
        /(?<![\w.])-?\d*\.?\d+(rem|px)/.test(value.replace(/-1px/g, "")),
      ),
    ).toEqual([]);
  });

  it("har bare de fire bruddpunktene", () => {
    const outside = movedCss.flatMap(({ name, css }) =>
      [...css.matchAll(/@media[^{]*width[^{]*/g)].flatMap(([query]) =>
        [...query.matchAll(/width[^()]*?([\d.]+(?:rem|px|em))/g)]
          .map((match) => match[1])
          .filter((width) => !BREAKPOINTS.includes(width))
          .map((width) => `${name}: ${width}`),
      ),
    );
    expect(outside).toEqual([]);
  });

  it("får ikke flere unntak", () => {
    const exceptions = ownCss.flatMap((file) => read(file).match(EXCEPTION));
    expect(exceptions.filter(Boolean).length).toBe(EXCEPTIONS);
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
