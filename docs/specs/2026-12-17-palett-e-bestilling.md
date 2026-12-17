# Bestilling: palett E og Titillium Web i Trenerutdanningsportalen

**Implement** palett E (golfforbundet.no) og Titillium Web i `portal/`, på egen gren med forhåndsvisning. Bygger leverer evidence. Bygger vurderer ikke resultatet selv.

## Context

- Repo: `Fenral/Portal-Trenerutdanning`, appen ligger i `portal/` (Next 16, pnpm, CSS-moduler, tokens i `src/components/ui/tokens.css`).
- Demosiden `trenerloftet-demo.vercel.app` har samme tokens som `demo/samlet-2026-12-17` (ca89781). Den er basen.
- Vedtatt 17.12.2026: skoggrønt byttes med fargene til golfforbundet.no. Skifer skall, himmelblå hovedhandling, Titillium Web. Flaggfargene beholdes som i dag.
- To filer ligger allerede på grenen `demo/farger-golfforbundet` og skal ikke endres:
  - `portal/src/components/ui/tokens.css` (sha256 `58ed9bb0960f3343bae8643292fab53146f090d20ac431da6760ff8aa1b0c7f1`)
  - `DESIGN.md` i repo-roten (sha256 `d39d174338fa4c5817c84872e73fad648c666c04b99356fcfb3ddeff90acef4d`)

## Steg

Commit etter hvert grønt steg. Stopp og rapporter hvis et steg ikke lar seg løse innenfor scope.

0. **Bekreft basen.** Sjekk i Vercel hvilken commit og deployment-ID `trenerloftet-demo` kjører, og noter begge. Er commiten ikke ca89781, stopp og spør.
1. **Gren.** `demo/farger-golfforbundet` finnes allerede, laget fra `demo/samlet-2026-12-17`. Hent den og jobb der.
2. **Tokens og DESIGN.md.** Ligger på grenen. Verifiser sha256 (krav 1 og 2) før du går videre.
3. **Hardkodede farger ut av modulene.**
   - `StudentShell.module.css` og `AdminShell.module.css`, sidemeny-blokken: `--nivaa-primary` og `--nivaa-primary-soft` → `var(--nivaa-accent)`. `--nivaa-on-primary` og `--nivaa-on-primary-soft` → `var(--nivaa-on-accent)`. `--nivaa-focus` → `var(--nivaa-on-sidebar)`.
   - `StudyTrack.module.css`, `.pennant[data-kind]`: deadline, practice, milestone og completion → `var(--nivaa-flag-deadline)` osv.
   - `PracticePlan.module.css` og `PracticeReport.module.css`: `#7fb595` → `var(--nivaa-accent)`. `color: #fff` → `var(--nivaa-on-primary)`.
4. **Hovedknapp.** `.nivaa-button--primary` i `ui.css`: `background` → `--nivaa-action`, `color` → `--nivaa-on-action`, `border` 1.5px `--nivaa-action-border`, hover → `--nivaa-action-hover`, active → `--nivaa-action-active`. Radius, høyde og padding er uendret. `:disabled` skal fortsatt vinne.
5. **Skrift.**
   - `layout.tsx`: bytt `Manrope` med `Titillium_Web` fra `next/font/google`, `weight: ["400", "600", "700"]`, `variable: "--font-titillium"`. Les Next-dokumentasjonen i `node_modules/next/dist/docs/` først, slik `AGENTS.md` krever.
   - Vekter i all CSS under `src/`: 450 og 500 → 400. 550 og 650 → 600. 720, 750, 800 og 850 → 700.
   - Sidetitler: den globale `h1`-regelen og sidenes egne `h1`-stiler → vekt 400.
   - `letter-spacing` under −0.01em → −0.01em.
   - Fjern `font-feature-settings` med `"tnum"` og `"ss01"` (`globals.css`, `ai-query/page.module.css`). Titillium Web har like brede sifre uten.
   - `global-error.tsx`: `background` → `#e9f2f4`, `color` → `#242322`, `fontFamily` starter med `"Titillium Web"`.
   - Oppdater kommentarer som nevner Manrope.
6. **Evidence.** Skriv `portal/docs/evidence/palett-e-gate.md` med én rad per krav under: kommando, faktisk output, bestått eller ikke. Legg skjermbilder i `portal/docs/evidence/palett-e/`.
7. **Push grenen** og rapporter URL-en til Vercel-forhåndsvisningen.

## Scope

**In scope:** fargetokens, de fem modulene i steg 3, `.nivaa-button--primary`, skriftbytte og vekter, `global-error.tsx`, `DESIGN.md`, evidence.

**Out of scope:**
- Nivåfarge som markør i fremdrift og «Nå»-noden. `level-1` til `level-3` står urørt.
- Levende tidslinje og annen ny bevegelse.
- Mørk modus.
- Statusfarger, KI-farger og diplomgull.
- NGF-logo i grensesnittet.
- Layout, spacing, radius og komponentstruktur.
- OKLCH som normativt format. Hex er normativt i denne runden.
- Opprydding i utdatert tekst i `DESIGN.md` utover det som ligger på grenen.

**Don't touch:** `portal/supabase/`, `src/features/**/*.ts(x)`-logikk, `tests/` (ingen test skal trenge endring), `.github/`.

## Constraints

- Ingen nye dependencies.
- Minimal diff. Ikke rydd i nabokode.
- Ingen hex i komponenter. Nye farger skal inn som tokens, og da skal du spørre først.
- Tokennavn endres ikke.

## Acceptance criteria

Alle er binære. Kjør kommandoene fra `portal/` der ikke annet står.

| # | Krav | Verify by |
|---|---|---|
| 1 | `tokens.css` er uendret | `sha256sum src/components/ui/tokens.css` gir `58ed9bb0960f…` |
| 2 | `DESIGN.md` er uendret | `sha256sum ../DESIGN.md` gir `d39d174338fa…` |
| 3 | Ingen hex i CSS utenfor tokens | `grep -rnE '#[0-9a-fA-F]{3,8}\b' src --include=*.css \| grep -v ui/tokens.css` gir 0 linjer |
| 4 | Ingen skoggrønne rester | `grep -rniE '0f4a2a\|125a30\|0e4a27\|d9eadf\|7fb595\|1b5b39\|3a7354\|294737' src` gir 0 linjer |
| 5 | Kun tre vekter | `grep -rhoE 'font-weight:\s*[0-9]+' src --include=*.css \| sort -u` gir nøyaktig 400, 600, 700 |
| 6 | Ingen tett sperring | `grep -rnE 'letter-spacing:\s*-0\.(01[1-9]\|0[2-9]\|[1-9])' src --include=*.css` gir 0 linjer |
| 7 | Manrope er borte | `grep -rni 'manrope\|ss01' src` gir 0 linjer |
| 8 | Valgt menypunkt er himmelblått | Playwright på `/student`, `/teacher`, `/admin`: `[aria-current="page"]` i sidemenyen har `background-color: rgb(140, 208, 229)` og `color: rgb(36, 35, 34)` |
| 9 | Hovedknappen følger `action` | Playwright på `/design-system`, knappen «Fortsett modul»: `background-color: rgb(140, 208, 229)`, `color: rgb(36, 35, 34)`, `border-color: rgb(51, 63, 72)`, `border-radius: 8px` |
| 10 | Flaggene har dagens farger | Playwright på `/student`, `.pennant` per `data-kind`: `fill` er `rgb(29, 111, 184)`, `rgb(23, 107, 58)`, `rgb(196, 81, 42)`, `rgb(107, 79, 163)` |
| 11 | Titillium Web er i bruk | Playwright på `/student`: `getComputedStyle(document.body).fontFamily` inneholder `Titillium`, og `[...document.fonts].some(f => /Titillium/.test(f.family) && f.status === "loaded")` er `true` |
| 12 | Sidetitler i normal vekt | Playwright på `/student`, `/teacher`, `/admin`: `h1` har `font-weight: 400` |
| 13 | Hurtigsjekken er grønn | `pnpm check:quick` avslutter med 0. Inkluderer `control-contrast.test.ts` uendret |
| 14 | E2E er grønn | `pnpm test:e2e` avslutter med 0, lokalt eller i CI. Kan den ikke kjøres, skriv det rett ut og oppgi hvorfor |
| 15 | Diffen holder seg i scope | `git diff --stat demo/samlet-2026-12-17` viser bare CSS, `layout.tsx`, `global-error.tsx`, `DESIGN.md`, `docs/specs/2026-12-17-palett-e-bestilling.md` og `portal/docs/evidence/` |
| 16 | Demosiden er urørt | `trenerloftet-demo.vercel.app` peker på samme deployment-ID som i steg 0 |
| 17 | Skjermbilder finnes | `/student`, `/teacher`, `/admin` og `/design-system` i 1280×900 og 390×844, åtte filer i `docs/evidence/palett-e/` |

Krav 8 til 12 måles med et engangsskript, ikke en ny test i `tests/`.

## Ask before

- Du installerer noe.
- Du endrer eller sletter en test.
- Du trenger en farge som ikke finnes som token.
- Du merger til `main` eller `demo/samlet-2026-12-17`.
- Du endrer domene, alias eller produksjonsdeploy i Vercel.
- Et krav bare kan nås ved å gå utenfor scope.

## Rapport

1. Evidence-tabellen, én rad per krav.
2. URL til forhåndsvisningen.
3. Avvik og ting du så, men lot ligge.

Ingen egenvurdering av utseendet. Det gjøres av en dommer i ny kontekst mot forhåndsvisningen.

## Kjent risiko som dommeren skal se på

- **Hovedknapp på isblå flate.** `next-step`-kortet har `primary-soft` som flate. Himmelblå har 1,23:1 mot den, så knappen bæres av skiferkanten. Blir den for svak, byttes de fem `action`-linjene i `tokens.css` til skifer.
- **Vekter.** Etiketter som sto i 650 blir 600, og alt over 700 blir 700. Hierarkiet kan bli flatere enn i dag.
- **Flagg og nivå.** `flag-practice` og `level-1` er begge grønne, `flag-milestone` og `level-3` begge oransje.
