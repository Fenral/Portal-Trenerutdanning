/**
 * Måler minimalreglene i DESIGN.md på alle sider for alle roller, på PC og
 * mobil, og leter etter gamle ord i det som faktisk vises.
 *
 *   node scripts/maal-regler.mjs            # alle brudd
 *   node scripts/maal-regler.mjs --kort     # bare antall per regel
 *   node scripts/maal-regler.mjs --rolle=kurslærer
 *   node scripts/maal-regler.mjs --klasser  # med klassenavn, for den som retter
 *
 * Kjøres mot en LOKAL portal med demodata på http://127.0.0.1:3100 (LOKALT.md).
 * Skriptet leser bare: det trykker aldri på en knapp og sender aldri et skjema.
 */
import { chromium } from "@playwright/test";
import { OLD_WORDS } from "./gamle-ord.mjs";

const BASE = process.env.MAAL_BASE ?? "http://127.0.0.1:3100";
if (!/^http:\/\/(127\.0\.0\.1|localhost)[:/]/.test(BASE)) {
  throw new Error("Skriptet kjøres bare mot en lokal portal.");
}
const SHORT = process.argv.includes("--kort");

const ROLES = [
  { alias: "student-selma", label: "deltaker T3" },
  { alias: "student-t2&niva=2", label: "deltaker T2" },
  { alias: "student-marius", label: "deltaker T1" },
  { alias: "student-for", label: "deltaker før start" },
  { alias: "student-ferdig", label: "deltaker fullført" },
  { alias: "teacher-t3", label: "kurslærer T3" },
  { alias: "teacher-t2", label: "kurslærer T2" },
  { alias: "teacher", label: "kurslærer T1" },
  {
    alias: "admin",
    label: "administrator",
    // Sider uten menypunkt, så de ikke glipper hvis lenka flyttes.
    extra: [
      "/admin/courses/b1030000-0000-0000-0000-000000000001",
      "/admin/beskjed",
      "/admin/epost",
      "/admin/people/duplicates",
    ],
  },
];
const VIEWPORTS = [
  { label: "PC", width: 1440, height: 900, mobile: false },
  { label: "mobil", width: 390, height: 844, mobile: true },
];
const SKIP =
  /^\/(test-login|api|resources|logg-inn|logg-ut|design-system|personvern)|\/open(\?|$)|\/kalender|\/nif\/|\/export|\/pdf|\/last-ned|^\/$/;
const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi;

// Én sidevisning per adresse uten spørring: filtre og kursvalg er samme side.
const patternOf = (path) => path.replace(/\?.*$/, "").replace(UUID, ":id");

/** Kjører i nettleseren. Returnerer ett sett brudd per regel. */
function measure({ mobile, oldWords, showClass }) {
  const debug = (el) =>
    showClass
      ? ` {${el.tagName} ${el.className || `i ${el.parentElement?.className}`}}`
      : "";
  const main = document.querySelector("main") ?? document.body;
  const visible = (el) => {
    const box = el.getBoundingClientRect();
    return (
      box.width > 2 &&
      box.height > 2 &&
      !el.closest('[class*="sr-only"]') &&
      el.checkVisibility({ opacityProperty: true, visibilityProperty: true })
    );
  };
  // Teksten øyet ser: uten det som bare er for skjermlesere.
  const seenText = (el) => {
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    const parts = [];
    while (walker.nextNode()) {
      const parent = walker.currentNode.parentElement;
      if (parent && visible(parent)) parts.push(walker.currentNode.nodeValue);
    }
    return parts.join(" ").replace(/\s+/g, " ").trim();
  };
  const words = (text) =>
    text.split(" ").filter((word) => /[\p{L}\p{N}]/u.test(word)).length;
  // Bunnmenyen dekker en del av skjermen og skal ikke telle som synlig flate.
  const bars = [...document.querySelectorAll("nav, [class*=tabBar]")].filter(
    (el) => {
      const box = el.getBoundingClientRect();
      return (
        mobile &&
        getComputedStyle(el).position === "fixed" &&
        box.top > innerHeight / 2 &&
        box.height < 120
      );
    },
  );
  const seenBottom = Math.min(
    innerHeight,
    ...bars.map((el) => el.getBoundingClientRect().top),
  );
  for (const el of bars) el.style.visibility = "hidden";
  const all = (selector) =>
    [...main.querySelectorAll(selector)].filter(visible);
  const out = {
    knapper: [],
    hovedknapp: [],
    rader: [],
    understrek: [],
    status: [],
    trykk: [],
    ord: [],
  };

  // 1. Knapper på ett til to ord. Rader som er knapper (navn, titler), valg i
  // en liste og foldede overskrifter er ikke knapper i denne forstand.
  for (const el of all(
    'button, a[class*="ds-button"], a[class*="nivaa-button"]',
  )) {
    if (
      el.closest('tr, summary, [class*="nivaa-row-button"], [role=radio]') &&
      !/ds-button|nivaa-button/.test(el.className)
    )
      continue;
    if (el.closest("li") && !/ds-button|nivaa-button/.test(el.className))
      continue;
    const text = seenText(el);
    if (words(text) > 2) out.knapper.push(text.slice(0, 60));
  }

  // 2. Én hovedknapp, synlig uten rulling.
  const primary = all(
    '.ds-button[data-variant="primary"], .nivaa-button--primary',
  );
  if (primary.length > 1)
    out.hovedknapp.push(
      `${primary.length}: ${primary.map(seenText).join(", ")}`,
    );
  // I et skjema med flere felt står knappen etter det siste feltet.
  const afterFields = primary.every(
    (el) =>
      (el
        .closest("form")
        ?.querySelectorAll("input:not([type=hidden]), textarea, select")
        .length ?? 0) > 2,
  );
  if (
    primary.length > 0 &&
    !afterFields &&
    !primary.some((el) => el.getBoundingClientRect().bottom <= seenBottom)
  )
    out.hovedknapp.push(
      `under første skjerm: ${primary.map(seenText).join(", ")}`,
    );

  // 3. Rader på 44 til 56 px. Måles på PC; på mobil brytes navn over to linjer.
  if (!mobile) {
    for (const el of all(
      'tbody tr, [class*="nivaa-row-button"], [class*="nivaa-click-row"]',
    )) {
      // Nøkkeltall og overskrifter er ikke rader i en liste.
      if (
        el.closest("dl, h2, h3") ||
        el.querySelector("textarea, details[open], tr")
      )
        continue;
      const height = Math.round(el.getBoundingClientRect().height);
      if (height > 57 || height < 43)
        out.rader.push(`${height}px ${seenText(el).slice(0, 40)}`);
    }
  }

  // 4. Frittstående lenker uten understrek. Lenker inne i en setning skal ha
  // det. Tilbakelenker og e-postadresser venter på Sivert.
  for (const el of all("a, button")) {
    if (!getComputedStyle(el).textDecorationLine.includes("underline"))
      continue;
    if (
      el.closest('nav, [class*="back" i]') ||
      /^mailto:|^tel:/.test(el.getAttribute("href") ?? "")
    )
      continue;
    const parent = el.closest("p, li, dd");
    const own = seenText(el).length;
    const around = parent ? seenText(parent).length : own;
    if (around - own < 12)
      out.understrek.push(seenText(el).slice(0, 40) + debug(el));
  }

  // 5. Nøytrale statuser gjentatt nedover en liste.
  const neutral =
    /^(I rute|Aktiv|Aldri logget inn|Mangler|Ikke fullført|Ikke registrert ennå|Ikke startet|Valgfri|Obligatorisk)$/i;
  const counts = new Map();
  for (const el of all("span, td, p, small, dd, strong")) {
    const text = seenText(el);
    if ([...el.children].some((child) => seenText(child) === text)) continue;
    // Statuskolonnen i deltakertabellen viser alle statusene (DESIGN.md).
    if (text === "I rute" && el.closest("table")) continue;
    if (neutral.test(text)) counts.set(text, (counts.get(text) ?? 0) + 1);
  }
  for (const [text, count] of counts)
    if (count > 2) out.status.push(`${text} ×${count}`);

  // 6. Trykkflater på minst 44 px på mobil.
  if (mobile) {
    for (const el of all(
      "a, button, select, summary, textarea, input:not([type=hidden])",
    )) {
      let target = el;
      if (
        el.matches("input[type=radio], input[type=checkbox], input[type=file]")
      )
        target = el.closest("label") ?? el;
      if (target.getBoundingClientRect().height >= 43.5) continue;
      if (el.tagName === "A" && getComputedStyle(el).display === "inline") {
        const parent = el.closest("p, li, dd, td");
        if (
          parent &&
          seenText(parent).length - seenText(el).length >= 12 &&
          !el.closest("tr")
        )
          continue;
      }
      target.scrollIntoView({ block: "center", behavior: "instant" });
      const box = target.getBoundingClientRect();
      const x = box.left + Math.min(box.width / 2, 40);
      const y = box.top + box.height / 2;
      const hit = (dy) => {
        const found = document.elementFromPoint(x, y + dy);
        return found && (target === found || target.contains(found));
      };
      if (hit(-21) && hit(21)) continue;
      out.trykk.push(
        `${Math.round(box.height)}px ${(seenText(el) || el.getAttribute("aria-label") || el.tagName).slice(0, 30)}${debug(el)}`,
      );
    }
  }

  // Gamle ord: alt som kan leses, også av skjermlesere, og fanetittelen.
  const readable = [
    document.title,
    document.body.innerText,
    ...[
      ...document.querySelectorAll("[aria-label], [title], [placeholder]"),
    ].flatMap((el) => [
      el.getAttribute("aria-label"),
      el.getAttribute("title"),
      el.getAttribute("placeholder"),
    ]),
    ...[...document.querySelectorAll("a[href]")].map((el) =>
      el.getAttribute("href"),
    ),
    ...[...document.querySelectorAll("details, [class*=sr-only]")].map(
      (el) => el.textContent,
    ),
  ]
    .filter(Boolean)
    .join("\n");
  for (const source of oldWords) {
    const match = new RegExp(`.{0,20}(?:${source}).{0,15}`, "iu").exec(
      readable,
    );
    if (match) out.ord.push(match[0].trim());
  }
  return out;
}

async function crawl(browser, role, viewport) {
  const context = await browser.newContext({
    viewport: { width: viewport.width, height: viewport.height },
    isMobile: viewport.mobile,
    hasTouch: viewport.mobile,
    locale: "nb-NO",
    timezoneId: "Europe/Oslo",
  });
  await context.addInitScript(() => {
    // Velkomstguiden og sidetipsene regnes som sett.
    const original = Storage.prototype.getItem;
    Storage.prototype.getItem = function (key) {
      return /^trenerportal:(velkomstguide|sidetips)/.test(String(key))
        ? "1"
        : original.call(this, key);
    };
  });
  const page = await context.newPage();
  await page.route(
    (url) => url.origin !== BASE,
    (route) => route.abort(),
  );
  await page.goto(`${BASE}/test-login?as=${role.alias}`, { waitUntil: "load" });
  const queue = [...(role.extra ?? []), page.url().replace(BASE, "")];
  const seen = new Set();
  const results = [];
  while (queue.length > 0) {
    const path = queue.shift();
    const pattern = patternOf(path);
    if (seen.has(pattern) || seen.size > 70) continue;
    seen.add(pattern);
    let response = await page.goto(BASE + path, { waitUntil: "load" });
    // Under last kan den lokale databasen svikte og siden svare 404. En ekte
    // blindvei svarer 404 også andre gang.
    if (response?.status() === 404) {
      await page.waitForTimeout(1500);
      response = await page.goto(BASE + path, { waitUntil: "load" });
    }
    await page.waitForTimeout(80);
    const read = async () => ({
      rules: await page.evaluate(measure, {
        mobile: viewport.mobile,
        showClass: process.argv.includes("--klasser"),
        oldWords: OLD_WORDS.map((word) => word.source),
      }),
      links: await page.$$eval("a[href]", (nodes) =>
        nodes.map((node) => node.href),
      ),
    });
    // Noen sider retter adressen selv (kursvalget). Da leses de på nytt.
    const { rules, links } = await read().catch(async () => {
      await page.waitForLoadState("networkidle");
      return read();
    });
    results.push({ pattern, http: response?.status(), rules });
    for (const link of links) {
      if (!link.startsWith(BASE)) continue;
      const url = new URL(link);
      const next = url.pathname + url.search;
      if (!SKIP.test(next) && !seen.has(patternOf(next))) queue.push(next);
    }
  }
  await context.close();
  return results;
}

// Bare én rolle: --rolle=administrator
const only = process.argv.find((arg) => arg.startsWith("--rolle="))?.slice(8);
const jobs = ROLES.filter((role) => !only || role.label.includes(only)).flatMap(
  (role) => VIEWPORTS.map((viewport) => ({ role, viewport })),
);
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || undefined,
});
const totals = {};
let pages = 0;
const lines = [];
const workers = Array.from({ length: 6 }, async () => {
  for (let job = jobs.shift(); job; job = jobs.shift()) {
    for (const result of await crawl(browser, job.role, job.viewport)) {
      pages += 1;
      const { pattern, http, rules } = result;
      if (http !== 200)
        lines.push(`HTTP ${http} | ${job.role.label} | ${pattern}`);
      for (const [rule, found] of Object.entries(rules)) {
        const group = `${rule}${rule === "trykk" && job.role.alias === "admin" ? " (administrator)" : ""}`;
        totals[group] = (totals[group] ?? 0) + found.length;
        if (found.length === 0) continue;
        const unique = [...new Set(found)];
        lines.push(
          `${rule} | ${job.role.label}, ${job.viewport.label} | ${pattern} | ${found.length} | ${unique.slice(0, 5).join(" ; ")}`,
        );
      }
    }
  }
});
await Promise.all(workers);
await browser.close();
if (!SHORT) console.log(lines.sort().join("\n"));
console.log(`\n${pages} sidevisninger. Brudd per regel:`);
console.table(totals);
