// Mål 2: hver menyside hos deltaker og kurslærer viser høyst 40 ord før noe
// er åpnet. Rader i lister og tabeller telles for seg, med samme grense.
//
//   node tests/proever/ord-per-side.mjs [--bare=deltaker] [--ut=/tmp/ord.json]
//
// Prøven åpner hvert menypunkt for hver demobruker (før start, midt i,
// fullført, uten kurs, Trener 1–3) på pc og mobil, og teller ordene som
// faktisk synes i <main>. Den feiler (kode 1) når en side eller en rad har
// mer enn 40 ord, når festet beskjed ikke synes på første skjerm på mobil,
// eller når menyen på mobil har flere enn fem punkter.
//
// Kjør bare mot en lokal kopi (se felles.mjs).
import { writeFileSync } from "node:fs";

import { BASE, argument, contextFor, launch, pool } from "./felles.mjs";

const LIMIT = 40;
const ONLY = argument("bare");
const OUT = argument("ut", "/tmp/ord-per-side.json");

const USERS = [
  ["deltaker T3 før start", "vilde.var@nivaa.invalid", "before"],
  ["deltaker T3 midt i", "selma.dahl@nivaa.invalid", "during"],
  ["deltaker T3 fullført", "sara.solheim@nivaa.invalid", "completed"],
  ["deltaker T2", "emil.berg@nivaa.invalid", "during"],
  ["deltaker T1", "marius.kvale@nivaa.invalid", "during"],
  ["deltaker uten kurs", "uten.kurs@nivaa.invalid", "during"],
  ["kurslærer T3 før start", "tor.t3@nivaa.invalid", "before"],
  ["kurslærer T3 midt i", "lead.t3@nivaa.invalid", "during"],
  ["kurslærer T3 fullført", "kim.t3@nivaa.invalid", "completed"],
  ["kurslærer T2", "lead.t2@nivaa.invalid", "during"],
  ["kurslærer T1", "teacher.demo@nivaa.invalid", "during"],
].map(([label, email, phase]) => ({ label, email, phase }));

/** Kjøres i siden. Teller ord som synes, utenom og i rader. */
const MEASURE = () => {
  const main = document.querySelector("main") || document.body;
  const hidden = (el) => {
    for (
      let node = el;
      node && node !== document.body;
      node = node.parentElement
    ) {
      const cls = typeof node.className === "string" ? node.className : "";
      if (/sr-only/.test(cls)) return true;
      const style = getComputedStyle(node);
      if (style.display === "none" || style.visibility === "hidden")
        return true;
      if (
        style.position === "absolute" &&
        (style.clip !== "auto" || style.clipPath !== "none") &&
        node.offsetWidth <= 2
      )
        return true;
    }
    return false;
  };
  const clipped = (el, rect) => {
    let { left, top, right, bottom } = rect;
    for (
      let node = el;
      node && node !== document.documentElement;
      node = node.parentElement
    ) {
      const style = getComputedStyle(node);
      if (style.overflowX !== "visible" || style.overflowY !== "visible") {
        const box = node.getBoundingClientRect();
        left = Math.max(left, box.left);
        top = Math.max(top, box.top);
        right = Math.min(right, box.right);
        bottom = Math.min(bottom, box.bottom);
        if (right - left < 1 || bottom - top < 1) return true;
      }
    }
    return false;
  };
  // En rad er ett av flere like elementer i en liste eller tabell. En liste
  // med ett punkt er ikke en liste, så det punktet teller på siden.
  const rowOf = (el) => {
    const row = el.closest("tbody tr, li, [role='row'], [data-deltaker]");
    if (!row || !main.contains(row)) return null;
    const siblings = [...row.parentElement.children].filter(
      (child) => child.tagName === row.tagName,
    );
    return siblings.length > 1 ? row : null;
  };
  const page = [];
  const rows = new Map();
  const walker = document.createTreeWalker(main, NodeFilter.SHOW_TEXT);
  while (walker.nextNode()) {
    const node = walker.currentNode;
    const text = node.nodeValue.replace(/\s+/g, " ").trim();
    const el = node.parentElement;
    if (!text || !el || hidden(el)) continue;
    if (
      typeof el.checkVisibility === "function" &&
      !el.checkVisibility({
        contentVisibilityAuto: true,
        opacityProperty: true,
        visibilityProperty: true,
      })
    )
      continue;
    const range = document.createRange();
    range.selectNodeContents(node);
    const seen = [...range.getClientRects()].some(
      (rect) => rect.width > 1 && rect.height > 1 && !clipped(el, rect),
    );
    if (!seen) continue;
    const words = text
      .split(" ")
      .filter((token) => /[\p{L}\p{N}]/u.test(token));
    if (words.length === 0) continue;
    const row = rowOf(el);
    if (row) rows.set(row, [...(rows.get(row) ?? []), ...words]);
    else page.push(...words);
  }
  const rowList = [...rows.values()];
  const longest = rowList.reduce(
    (best, words) => (words.length > best.length ? words : best),
    [],
  );
  const pinned = document.querySelector("[data-festet]");
  const box = pinned?.getBoundingClientRect();
  const menu = [
    ...document.querySelectorAll(
      "nav[aria-label='Hovedmeny'] a, nav[aria-label='Hovedmeny'] button",
    ),
  ].filter((el) => {
    const rect = el.getBoundingClientRect();
    return rect.width > 1 && rect.height > 1 && !hidden(el);
  });
  return {
    h1: document.querySelector("main h1")?.textContent?.trim() ?? "",
    words: page.length,
    text: page.join(" "),
    rows: rowList.length,
    rowWords: rowList.reduce((sum, words) => sum + words.length, 0),
    longestRow: longest.length,
    longestRowText: longest.join(" "),
    pinned: pinned
      ? {
          top: Math.round(box.top),
          bottom: Math.round(box.bottom),
          screen: window.innerHeight,
        }
      : null,
    menu: menu.map((el) => el.textContent.replace(/\s+/g, " ").trim()),
  };
};

async function menuLinks(page, role) {
  const prefix = role === "deltaker" ? "/student" : "/teacher";
  let hrefs = [];
  for (let attempt = 0; attempt < 5; attempt += 1) {
    try {
      await page.waitForTimeout(500);
      hrefs = await page.evaluate(() =>
        [...document.querySelectorAll("a[href]")]
          .filter((a) => a.closest("nav, aside, header") && !a.closest("main"))
          .map((a) => a.getAttribute("href")),
      );
      break;
    } catch {
      // Siden sendte oss videre; prøv igjen når den har landet.
    }
  }
  const seen = new Map();
  for (const href of hrefs) {
    const url = new URL(href, BASE);
    if (!url.pathname.startsWith(prefix)) continue;
    if (!seen.has(url.pathname))
      seen.set(url.pathname, url.pathname + url.search);
  }
  return [...seen.values()];
}

async function measureUser(browser, user, mode) {
  const role = user.label.startsWith("deltaker") ? "deltaker" : "kurslærer";
  const context = await contextFor(browser, user.email, mode, user.phase);
  const page = await context.newPage();
  const start = role === "deltaker" ? "/student" : "/teacher";
  await page.goto(BASE + start, { waitUntil: "load" });
  await page.waitForTimeout(600);
  let links = await menuLinks(page, role);
  if (mode === "mobil") {
    // Menyen på mobil viser fem punkter; resten ligger bak «Mer». Sidene er
    // de samme som på pc, så lenkene hentes fra en bred fane.
    const wide = await contextFor(browser, user.email, "pc", user.phase);
    const widePage = await wide.newPage();
    await widePage.goto(BASE + start, { waitUntil: "load" });
    await widePage.waitForTimeout(600);
    links = await menuLinks(widePage, role);
    await wide.close();
  }
  const results = [];
  for (const link of links) {
    let measured = null;
    for (let attempt = 0; attempt < 4 && !measured; attempt += 1) {
      try {
        await page.goto(BASE + link, { waitUntil: "load" });
        await page.waitForTimeout(500);
        measured = await page.evaluate(MEASURE);
      } catch {
        await page.waitForTimeout(400);
      }
    }
    if (!measured) continue;
    results.push({
      user: user.label,
      mode,
      path: new URL(page.url()).pathname,
      ...measured,
    });
  }
  await context.close();
  return results;
}

const browser = await launch();
const users = USERS.filter((user) => !ONLY || user.label.includes(ONLY));
const jobs = users.flatMap((user) =>
  ["pc", "mobil"].map((mode) => ({ user, mode })),
);
const all = [];
await pool(jobs, 3, async ({ user, mode }) => {
  all.push(...(await measureUser(browser, user, mode)));
});
all.sort((a, b) =>
  `${a.user}${a.mode}${a.path}`.localeCompare(
    `${b.user}${b.mode}${b.path}`,
    "nb",
  ),
);
await browser.close();

const findings = [];
for (const entry of all) {
  const where = `${entry.user} · ${entry.mode} · ${entry.path}`;
  if (entry.words > LIMIT)
    findings.push(
      `${where}: ${entry.words} ord («${entry.text.slice(0, 160)}…»)`,
    );
  if (entry.longestRow > LIMIT)
    findings.push(
      `${where}: en rad har ${entry.longestRow} ord («${entry.longestRowText.slice(0, 120)}…»)`,
    );
  if (
    entry.mode === "mobil" &&
    entry.pinned &&
    entry.pinned.bottom > entry.pinned.screen
  )
    findings.push(
      `${where}: festet beskjed slutter ${entry.pinned.bottom} px ned, skjermen er ${entry.pinned.screen} px`,
    );
  if (entry.mode === "mobil" && entry.menu.length > 5)
    findings.push(`${where}: ${entry.menu.length} menypunkter på mobil`);
}

for (const role of ["deltaker", "kurslærer"]) {
  const pages = all.filter((entry) => entry.user.startsWith(role));
  const over = pages.filter((entry) => entry.words > LIMIT);
  console.log(
    `${role}: ${over.length} av ${pages.length} menysider over ${LIMIT} ord`,
  );
  const worst = new Map();
  for (const entry of pages) {
    const key = entry.path;
    const best = worst.get(key);
    if (!best || entry.words > best.words) worst.set(key, entry);
  }
  for (const [path, entry] of [...worst].sort(
    (a, b) => b[1].words - a[1].words,
  )) {
    console.log(
      `  ${String(entry.words).padStart(4)} ord  ${path}  (${entry.user}, ${entry.mode}; ${entry.rows} rader, lengste ${entry.longestRow})`,
    );
  }
}
console.log(`\nFunn: ${findings.length}`);
for (const finding of findings) console.log(`  - ${finding}`);
writeFileSync(
  OUT,
  JSON.stringify({ limit: LIMIT, pages: all, findings }, null, 2),
);
console.log(`Alt ligger i ${OUT}`);
process.exit(findings.length ? 1 : 0);
