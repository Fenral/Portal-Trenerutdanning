import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

/**
 * DESIGN.md, oversiktssiden og koden skal si det samme. Endrer du en verdi
 * eller lager en komponent, må du endre beskrivelsen og /design-system i
 * samme slengen.
 */
const root = process.cwd();
const read = (path: string) => readFileSync(join(root, path), "utf8");
const design = read("../DESIGN.md");
const tokens = read("src/components/ui/tokens.css");
const theme = read("src/components/ui/theme/trener.css");
const overview = read("src/app/design-system/page.tsx");

/** Verdien til et token, fulgt videre til temaet når det peker dit. */
function resolve(name: string): string {
  const source = name.startsWith("ds-") ? theme : tokens;
  const value = new RegExp(`--${name}:\\s*([^;]+);`).exec(source)?.[1].trim();
  if (!value) return `--${name} finnes ikke`;
  const alias = /^var\(--([\w-]+)\)$/.exec(value);
  return alias ? resolve(alias[1]) : value;
}

function table(heading: string): Map<string, string> {
  const section = design.split(new RegExp(`^#+ ${heading}$`, "m"))[1] ?? "";
  const rows = section
    .split(/^#/m)[0]
    .matchAll(/^\| `([\w-]+)`\s*\|([^|]+)\|/gm);
  return new Map([...rows].map(([, name, value]) => [name, value.trim()]));
}

const px = (value: string) =>
  value.endsWith("rem") ? `${Number.parseFloat(value) * 16} px` : value;

const names = (prefix: string) =>
  [...tokens.matchAll(new RegExp(`--nivaa-${prefix}-([\\w-]+):`, "g"))].map(
    (match) => match[1],
  );

describe("DESIGN.md stemmer med koden", () => {
  it("har riktig verdi på alle fargene", () => {
    const colors = table("Colors");
    expect(colors.size).toBeGreaterThan(40);
    for (const [name, value] of colors) {
      const hex = value.replaceAll("`", "").toLowerCase();
      expect(`${name} ${resolve(`nivaa-${name}`).toLowerCase()}`).toBe(
        `${name} ${hex}`,
      );
    }
  });

  it("har alle skriftstørrelsene, med riktig verdi", () => {
    const sizes = table("Typography");
    for (const name of names("font-size")) {
      const size = px(resolve(`nivaa-font-size-${name}`));
      expect(`${name} ${sizes.get(name)}`).toBe(`${name} ${size}`);
    }
  });

  it("har alle avstandene, med riktig verdi", () => {
    const spaces = table("Spacing");
    for (const name of names("space").filter((name) => name !== "fluid")) {
      const size = px(resolve(`nivaa-space-${name}`));
      expect(`${name} ${spaces.get(name)}`).toBe(`${name} ${size}`);
    }
  });
});

/** Uten eget utseende, eller en hel side. De har derfor ingen plass der. */
const NOT_ON_OVERVIEW = [
  "ConsumeNotice",
  "OpenOnHash",
  "ThreadNotice",
  "PageSkeleton",
  "SegmentError",
  "ThreadList",
  "MessageThread",
];

describe("oversiktssiden viser alt", () => {
  it("har alle komponentene i components/ui", () => {
    const components = readdirSync(join(root, "src/components/ui"))
      .filter((file) => file.endsWith(".tsx"))
      .flatMap((file) =>
        [
          ...read(`src/components/ui/${file}`).matchAll(
            /^export function ([A-Z]\w+)/gm,
          ),
        ].map((match) => match[1]),
      )
      .filter((name) => !NOT_ON_OVERVIEW.includes(name));
    expect(components.length).toBeGreaterThan(5);
    expect(components.filter((name) => !overview.includes(`<${name}`))).toEqual(
      [],
    );
  });

  it("har alle toner og knappetyper", () => {
    const union = (file: string, type: string) =>
      [
        ...(
          new RegExp(`type ${type} =([^;]+);`).exec(
            read(`src/components/ui/${file}`),
          )?.[1] ?? ""
        ).matchAll(/"(\w+)"/g),
      ].map((match) => match[1]);
    const tones = [
      ...union("Status.tsx", "StatusTone").map((t) => `<Status tone="${t}"`),
      ...union("Notice.tsx", "NoticeTone").map((t) => `tone="${t}"`),
    ];
    expect(tones.length).toBe(9);
    expect(tones.filter((tone) => !overview.includes(tone))).toEqual([]);

    const priorities = [
      ...(
        /const variants = \{([^}]+)\}/.exec(
          read("src/components/ui/Button.tsx"),
        )?.[1] ?? ""
      ).matchAll(/^\s*(\w+):/gm),
    ].map((match) => match[1]);
    expect(priorities.length).toBeGreaterThan(1);
    expect(
      priorities.filter((name) => !overview.includes(`priority="${name}"`)),
    ).toEqual([]);
  });

  it("har felt med hjelpetekst, feil og sperret tilstand", () => {
    for (const state of ["hint=", "error=", "disabled"]) {
      expect(overview).toContain(state);
    }
  });
});
