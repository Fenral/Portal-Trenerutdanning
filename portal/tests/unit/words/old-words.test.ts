// @vitest-environment node
import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";

import ts from "typescript";
import { describe, expect, it } from "vitest";

import { OLD_WORDS } from "../../../scripts/gamle-ord.mjs";

/**
 * Vakt for Siverts ord: innlevering, kursleder, redaktør, veileder, mentor og «Du er
 * her» skal ikke tilbake i noe en bruker kan lese. Den leser all tekst i koden
 * (ikke kommentarer), adressene og testinnholdet i databasen.
 */
const root = fileURLToPath(new URL("../../../", import.meta.url));

/** Skrevet av andre enn portalen, så ordet må stå for at koden virker. */
const ALLOWED = [
  // Kolonnenavnet i påmeldingslista fra Checkin.
  {
    file: /^src\/features\/import\/checkin-plan\.ts$/,
    text: /^((navn på|navn|e-post|epost|e-post til) )?(veileder|mentor(s|ens)?)( (navn|e-post|epost))?$/,
  },
  // Nøkkelen til demolenkene. Endres den, får demoen doble lenker.
  { file: /20261220_fullfort_kull\.sql$/, text: /md5\('demo-veileder-a:'/ },
];

function files(directory: string, extension: RegExp): string[] {
  return readdirSync(join(root, directory), {
    recursive: true,
    withFileTypes: true,
  })
    .filter((entry) => entry.isFile() && extension.test(entry.name))
    .map((entry) => relative(root, join(entry.parentPath, entry.name)));
}

function textIn(source: string, name: string): string[] {
  const texts: string[] = [];
  const visit = (node: ts.Node) => {
    if (
      ts.isStringLiteralLike(node) ||
      ts.isJsxText(node) ||
      ts.isTemplateHead(node) ||
      ts.isTemplateMiddleOrTemplateTail(node)
    )
      texts.push(node.text.replace(/\s+/g, " ").trim());
    ts.forEachChild(node, visit);
  };
  visit(
    ts.createSourceFile(
      name,
      source,
      ts.ScriptTarget.Latest,
      false,
      name.endsWith("x") ? ts.ScriptKind.TSX : ts.ScriptKind.TS,
    ),
  );
  return texts;
}

function oldWordsIn(name: string, texts: readonly string[]): string[] {
  return texts.flatMap((text) =>
    ALLOWED.some((rule) => rule.file.test(name) && rule.text.test(text))
      ? []
      : OLD_WORDS.filter(({ source }) =>
          new RegExp(source, "iu").test(text),
        ).map(({ use }) => `${name}: «${text.slice(0, 80)}» (bruk: ${use})`),
  );
}

const withoutSqlComments = (sql: string) =>
  sql.replace(/\/\*[\s\S]*?\*\//g, "").replace(/--.*$/gm, "");

describe("gamle ord", () => {
  it("står ikke i noen tekst i koden", () => {
    const found = files("src", /\.tsx?$/).flatMap((name) =>
      oldWordsIn(name, textIn(readFileSync(join(root, name), "utf8"), name)),
    );
    expect(found).toEqual([]);
  });

  it("står ikke i en adresse", () => {
    const found = files("src/app", /^(page|route)\.tsx?$/).flatMap((name) =>
      oldWordsIn(name, [name]),
    );
    expect(found).toEqual([]);
  });

  it("står ikke i innholdet som legges i databasen", () => {
    const names = [
      "supabase/seed.sql",
      ...files("supabase/demo", /\.sql$/),
      ...files("supabase/production", /\.sql$/),
    ];
    const found = names.flatMap((name) =>
      oldWordsIn(
        name,
        withoutSqlComments(readFileSync(join(root, name), "utf8")).split("\n"),
      ),
    );
    expect(found).toEqual([]);
  });

  it("slår ut når noen skriver et gammelt ord", () => {
    const planted = [
      '<h1 title="Ny innlevering">Hei</h1>',
      "<p>Din kursleder svarer</p>",
      "const a = `Redaktør ${1}`;",
      'const b = "Veileder mangler";',
      "<p>Send til mentoren</p>",
      "<b>Du er her</b>",
    ];
    for (const source of planted)
      expect(
        oldWordsIn("plantet.tsx", textIn(source, "plantet.tsx")),
      ).toHaveLength(1);
    expect(
      textIn("// innlevering\nconst a = 1; /* kursleder */", "plantet.tsx"),
    ).toEqual([]);
  });
});
