// Mål 1: deltakeren får samme svar overalt.
//
// Prøven logger inn som hver deltaker, kurslæreren og administratoren, og
// leser svarene sidene viser. Et svar er et element merket `data-svar`
// (neste steg, status, pensum, praksis, oppmøte, eksamen, krav). Verdien er
// teksten brukeren ser. To sider som viser ulikt svar om samme deltaker, er
// en motsigelse. En side som ender i «Du har ikke tilgang», er en blindvei.
//
//   node tests/proever/samme-svar.mjs                alle påmeldinger
//   node tests/proever/samme-svar.mjs --bare=T3      bare navn/kurs som inneholder T3
//   node tests/proever/samme-svar.mjs --jobber=6     flere faner samtidig
//
// Krever lokal Supabase med demodata og tests/proever/samme-svar-data.sql,
// og portalen på http://127.0.0.1:3100 med DEMO_MODE=true.
import { writeFileSync } from "node:fs";

import {
  ADMIN_EMAIL,
  BASE,
  argument,
  contextFor,
  launch,
  loadParticipants,
  pool,
} from "./felles.mjs";

const ONLY = argument("bare");
const JOBS = Number(argument("jobber", "4"));
const OUT = argument("ut", "/tmp/samme-svar.json");

/** Sidene der svaret SKAL stå. Mangler det, teller det som «(mangler)». */
const EXPECTED = {
  "deltaker Hjem": ["neste", "pensum", "praksis"],
  "deltaker Læringsløp": ["neste", "pensum", "praksis", "oppmote", "krav"],
  "kurslærer liste": ["status", "pensum", "praksis", "oppmote"],
  "kurslærer deltaker": ["pensum", "praksis", "oppmote", "krav"],
  "administrator liste": ["pensum", "praksis", "oppmote"],
  "administrator deltaker": ["praksis", "oppmote"],
};
/** Bare Trener 2 og 3 har eksamen. */
const EXAM_PAGES = [
  "deltaker Hjem",
  "deltaker Læringsløp",
  "kurslærer liste",
  "kurslærer deltaker",
  "administrator liste",
];

/** Måler en versjon fra før merkene fantes: leser «Neste steg» fra overskriften. */
const BEFORE_TAGS = argument("uten-merker") !== null;

const READ = (beforeTags) => {
  const clean = (text) => (text ?? "").replace(/\s+/g, " ").trim();
  const answers = [];
  for (const element of document.querySelectorAll("[data-svar]")) {
    answers.push({
      key: element.dataset.svar,
      owner: element.closest("[data-deltaker]")?.dataset.deltaker ?? "",
      text: clean(element.dataset.verdi ?? element.textContent),
      done: element.dataset.ferdig ?? null,
    });
  }
  if (beforeTags) {
    const element =
      document.querySelector("#neste-title") ??
      document.querySelector("[aria-labelledby=action-title] strong");
    if (element) {
      answers.push({
        key: "neste",
        owner: "",
        text: clean(element.textContent),
        done: null,
      });
    }
  }
  const main = document.querySelector("main") ?? document.body;
  const heading = clean(document.querySelector("h1")?.textContent);
  const blind =
    /Du har ikke tilgang|Fant ikke|Noe gikk galt|404|500/.test(heading) ||
    /Fant ikke|404/.test(document.title);
  return {
    answers,
    heading,
    blind,
    links: [...main.querySelectorAll("a[href]")].map((a) =>
      a.getAttribute("href"),
    ),
    menu: [...document.querySelectorAll("nav a[href]")].map((a) =>
      a.getAttribute("href"),
    ),
  };
};

async function read(page, path) {
  let status = 0;
  let failure = null;
  // En videresending fra forrige side kan avbryte navigeringen; prøv igjen.
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      const response = await page.goto(BASE + path, {
        waitUntil: "load",
        timeout: 120_000,
      });
      status = response?.status() ?? 0;
      failure = null;
      break;
    } catch (error) {
      failure = String(error).slice(0, 160);
      await page.waitForTimeout(500);
    }
  }
  if (failure) {
    return {
      error: failure,
      answers: [],
      links: [],
      menu: [],
      blind: true,
      status,
      heading: failure,
      url: path,
    };
  }
  // En side kan sende videre i nettleseren rett etter lasting.
  let result = null;
  for (let attempt = 0; attempt < 4 && !result; attempt += 1) {
    try {
      result = await page.evaluate(READ, BEFORE_TAGS);
    } catch {
      await page.waitForLoadState("load").catch(() => {});
      await page.waitForTimeout(300);
    }
  }
  result ??= {
    answers: [],
    links: [],
    menu: [],
    blind: true,
    heading: "Siden lot seg ikke lese",
  };
  return {
    ...result,
    status,
    blind: result.blind || status >= 400,
    url: page.url().replace(BASE, ""),
  };
}

function own(result, enrollmentId) {
  const map = {};
  for (const answer of result.answers) {
    if (answer.owner && answer.owner !== enrollmentId) continue;
    map[answer.key] = { text: answer.text, done: answer.done };
  }
  return map;
}

const scope = (path, runId) =>
  `${path}${path.includes("?") ? "&" : "?"}kurs=${runId}`;

function internal(href, from) {
  try {
    const url = new URL(href, BASE + from);
    if (url.origin !== new URL(BASE).origin) return null;
    const path = url.pathname + url.search;
    if (
      /^\/(api|test-login|logg-inn|resources)\b|\/kalender|\/open(\?|$)|\.pdf|\/diplom|\/last-ned|\/download/.test(
        path,
      ) ||
      path === "/"
    ) {
      return null;
    }
    return path;
  } catch {
    return null;
  }
}

const participants = (await loadParticipants()).filter(
  (row) => !ONLY || `${row.name} ${row.runTitle}`.includes(ONLY),
);
console.error(`${participants.length} påmeldinger`);

const browser = await launch();
/** enrollmentId -> { "side": { key: {text, done} } } */
const seen = new Map();
const blind = [];
const withoutAccount = [];
const note = (participant, pageName, answers) => {
  const entry = seen.get(participant.enrollmentId) ?? {};
  entry[pageName] = answers;
  seen.set(participant.enrollmentId, entry);
};

// 1. Deltakeren selv: menysidene, og sidene de lenker til.
await pool(participants, JOBS, async (participant) => {
  let context;
  try {
    context = await contextFor(browser, participant.email);
  } catch {
    // Oppdiktet deltaker uten brukerkonto: bare kurslærer og administrator.
    withoutAccount.push(participant.name);
    return;
  }
  const page = await context.newPage();
  const { runId, enrollmentId } = participant;
  const home = await read(page, scope("/student", runId));
  note(participant, "deltaker Hjem", own(home, enrollmentId));
  const path = await read(page, scope("/student/studieplan", runId));
  note(participant, "deltaker Læringsløp", own(path, enrollmentId));

  const visited = new Set(["/student", "/student/studieplan"]);
  const pattern = (target) => {
    const url = new URL(target, BASE);
    url.searchParams.delete("kurs");
    return (url.pathname + url.search).replace(
      /[0-9a-f]{8}-[0-9a-f-]{27}/g,
      ":id",
    );
  };
  const queue = [];
  const push = (href, from, depth) => {
    const target = internal(href, from);
    if (!target || !target.startsWith("/student")) return;
    const key = pattern(target);
    if (visited.has(key)) return;
    visited.add(key);
    queue.push({ target, from, depth });
  };
  for (const result of [home, path]) {
    if (result.blind) {
      blind.push({
        who: participant.name,
        page: result.url,
        from: "meny",
        heading: result.heading,
      });
    }
    for (const href of result.menu) push(href, result.url, 1);
    // Bare de oppdiktede ytterpunktene og demodeltakerne går ett nivå dypere.
    for (const href of result.links) push(href, result.url, 2);
  }
  const deep =
    !participant.prove ||
    /P0 X0 (E0 )?O0|P2 X2 (E2 )?O2|P1 X1 (E1 )?O1/.test(participant.name);
  while (queue.length > 0) {
    const item = queue.shift();
    if (item.depth > 1 && !deep) continue;
    const result = await read(page, item.target);
    const name = `deltaker ${pattern(item.target)}`;
    note(participant, name, own(result, enrollmentId));
    if (result.blind) {
      blind.push({
        who: participant.name,
        page: item.target,
        from: item.from,
        heading: result.heading || result.error || String(result.status),
      });
    }
    if (item.depth === 1) {
      for (const href of result.links) push(href, result.url, 2);
    }
  }
  await context.close();
});

// 2. Kurslæreren og administratoren: listene og hver deltakers side.
const byRun = new Map();
for (const participant of participants) {
  const list = byRun.get(participant.runId) ?? [];
  list.push(participant);
  byRun.set(participant.runId, list);
}
for (const [runId, group] of byRun) {
  const teacherEmail = group[0].teacherEmail;
  for (const [role, email] of [
    ["kurslærer", teacherEmail],
    ["administrator", ADMIN_EMAIL],
  ]) {
    if (!email) continue;
    const context = await contextFor(browser, email);
    const page = await context.newPage();
    const listPath =
      role === "kurslærer"
        ? scope("/teacher/participants", runId)
        : `/admin/courses/${runId}`;
    const list = await read(page, listPath);
    if (list.blind) blind.push({ who: role, page: listPath, from: "meny" });
    for (const participant of group) {
      note(
        participant,
        `${role} liste`,
        ownRow(list, participant.enrollmentId),
      );
    }
    await page.close();
    await pool(group, JOBS, async (participant) => {
      const tab = await context.newPage();
      const detailPath =
        role === "kurslærer"
          ? scope(`/teacher/participants/${participant.enrollmentId}`, runId)
          : `/admin/courses/${runId}/deltaker/${participant.enrollmentId}`;
      const detail = await read(tab, detailPath);
      note(
        participant,
        `${role} deltaker`,
        own(detail, participant.enrollmentId),
      );
      if (detail.blind) {
        blind.push({
          who: `${role} om ${participant.name}`,
          page: detailPath,
          from: "liste",
        });
      }
      await tab.close();
    });
    await context.close();
  }
}
await browser.close();

function ownRow(result, enrollmentId) {
  const map = {};
  for (const answer of result.answers) {
    if (answer.owner !== enrollmentId) continue;
    map[answer.key] = { text: answer.text, done: answer.done };
  }
  return map;
}

// 3. Sammenlign.
const contradictions = [];
for (const participant of participants) {
  // Kurs uten publisert læringsløp: ingen av rollene har noe å vise ennå, så
  // det finnes ingen svar å sammenligne. Blindveiene sjekkes som for alle.
  if (!participant.published) continue;
  const pages = seen.get(participant.enrollmentId) ?? {};
  const keys = new Set();
  for (const answers of Object.values(pages)) {
    for (const key of Object.keys(answers)) keys.add(key);
  }
  for (const [pageName, expected] of Object.entries(EXPECTED)) {
    if (!pages[pageName]) continue;
    for (const key of expected) keys.add(key);
  }
  if (participant.level && participant.level > 1) keys.add("eksamen");
  for (const key of keys) {
    const texts = new Map();
    const dones = new Map();
    for (const [pageName, answers] of Object.entries(pages)) {
      const answer = answers[key];
      const required =
        (!BEFORE_TAGS || key === "neste") &&
        (EXPECTED[pageName]?.includes(key) ||
          (key === "eksamen" && EXAM_PAGES.includes(pageName)));
      if (!answer) {
        if (required) add(texts, "(mangler)", pageName);
        continue;
      }
      if (answer.done !== null) add(dones, answer.done, pageName);
      // En ferdig del kan vise «Fullført» i stedet for tallet.
      if (answer.done === "ja" && answer.text === "Fullført") continue;
      // Siden viser bare om kravet er oppfylt, ikke tallet.
      if (answer.text === "") continue;
      add(texts, answer.text, pageName);
    }
    // Ingen av sidene som skal vise svaret, viser det.
    if (
      !BEFORE_TAGS &&
      key !== "neste" &&
      key !== "status" &&
      texts.size === 1 &&
      texts.has("(mangler)")
    ) {
      contradictions.push({
        who: participant.name,
        course: participant.runTitle,
        key: `${key} (vises ikke)`,
        values: Object.fromEntries(texts),
      });
    }
    for (const [kind, values] of [
      ["verdi", texts],
      ["ferdig", dones],
    ]) {
      if (values.size > 1) {
        contradictions.push({
          who: participant.name,
          course: participant.runTitle,
          key: kind === "ferdig" ? `${key} (ferdig)` : key,
          values: Object.fromEntries(values),
        });
      }
    }
  }
}

function add(map, value, pageName) {
  map.set(value, [...(map.get(value) ?? []), pageName]);
}

const byKey = {};
for (const item of contradictions) {
  byKey[item.key] = (byKey[item.key] ?? 0) + 1;
}
const affected = new Set(contradictions.map((item) => item.who)).size;
const blindPatterns = new Set(
  blind.map((item) => item.page.replace(/[0-9a-f]{8}-[0-9a-f-]{27}/g, ":id")),
);

writeFileSync(
  OUT,
  JSON.stringify(
    { contradictions, blind, seen: Object.fromEntries(seen) },
    null,
    1,
  ),
);

console.log(
  `\nPåmeldinger prøvd: ${participants.length} (${withoutAccount.length} uten brukerkonto, sett bare fra kurslærer og administrator)`,
);
console.log(
  `Uten publisert læringsløp (bare blindveier sjekket): ${participants.filter((participant) => !participant.published).length}`,
);
console.log(`Motsigelser: ${contradictions.length} hos ${affected} deltakere`);
for (const [key, count] of Object.entries(byKey).sort()) {
  console.log(`  ${key}: ${count}`);
}
for (const item of contradictions.slice(0, 12)) {
  console.log(`  - ${item.who} · ${item.key}: ${JSON.stringify(item.values)}`);
}
console.log(`Blindveier: ${blind.length} (${blindPatterns.size} ulike sider)`);
for (const pattern of [...blindPatterns].slice(0, 20)) {
  const who = blind.filter(
    (item) =>
      item.page.replace(/[0-9a-f]{8}-[0-9a-f-]{27}/g, ":id") === pattern,
  );
  console.log(
    `  - ${pattern} (${who.length}), f.eks. ${who[0].who} fra ${who[0].from}`,
  );
}
console.log(`Alt ligger i ${OUT}`);
process.exit(contradictions.length + blind.length > 0 ? 1 : 0);
