---
version: alpha
name: Nivå Klassisk Premium
description: Et rolig og presist designsystem for trenerutdanning, forankret i én tydelig neste handling og premium materialitet.
source: http://127.0.0.1:47831/design.md
adopted_for: Trenerutdanningsportalen i norsk golf
---

# Nivå Klassisk Premium Design System

## Status og kilde

Dette er det vedtatte grunnsystemet for Trenerutdanningsportalen. Det erstatter den feilaktige «Nordisk feltmanual»-retningen som kort ble hentet fra en eldre pilot.

- Menneskelig referanse: `http://127.0.0.1:47831/design.html`
- Maskinlesbar kilde: `http://127.0.0.1:47831/design.md`
- Kontrollert visuelt og lest 30. august 2026.
- Revidert 17. desember 2026: palett og skrift er lagt om til golfforbundet.no (palett E, skifer skall). Layout, spacing, former, komponentstruktur og reglene under er uendret der ikke annet står.

## Overview

Nivå er et arbeidsverktøy for studenter, kurslærere og særforbund som samler læring, samlinger, klubbpraksis og vurdering. Klassisk Premium skal føles rolig, presist, tillitsvekkende og umiddelbart forståelig i daglig bruk. Den styrende komposisjonen er én dominant neste handling, støttet av praksisstatus og mentorfeedback — ikke en samling likeverdige instrumentkort. Koksgrå typografi, skifer skall, en kontrollert 8/4-komposisjon og taktile, hvite flater gir identitet uten sports-klisjeer. Fargene og skriften er de samme som på golfforbundet.no, slik at portalen leses som samme hus. Treningspuls er kun et guidet onboarding-mønster og skal ikke endre det permanente grensesnittets formspråk.

## Minimal tekst

Vedtatt 22. desember 2026 (Sivert): portalen skal ha minst mulig tekst i knappene og være ryddig. Mer informasjon får man ett klikk inn.

- **Knapper har ett eller to ord:** «Send», «Lagre», «Åpne», «Last ned». Hele meningen står i `aria-label` eller `nivaa-sr-only`, og den synlige teksten er med i navnet.
- **En listerad er tittel, nødvendig status og pil.** Dato, sted, forklaring og filer står på siden bak raden. Hele raden er knappen (`nivaa-row-button`).
- **Ingen undertitler eller versale etiketter** over overskriften. Kursnavnet står én gang, øverst i skallet.
- **Status vises bare når den krever noe.** «I rute», «Aktiv» og lignende står kun for skjermlesere.
- **Tomme deler vises ikke.** Er hele siden tom, holder én kort setning.
- **Det man sjelden trenger, ligger i `nivaa-fold`,** en lukket flate med tittel og pil.
- **Dette skal aldri kortes bort:** feilmeldinger med hva man gjør videre, advarsler før noe som ikke kan angres, frister og tilbakemeldinger. Hjelpesidene bærer de lange forklaringene.

## Colors

| Token               |     Verdi | OKLCH                    | Kilde                     |
| ------------------- | --------: | ------------------------ | ------------------------- |
| `canvas`            | `#E9F2F4` | `oklch(95.5% 0.010 213)` | golfforbundet.no          |
| `surface`           | `#FFFFFF` | `oklch(100.0% 0 0)`      |                           |
| `surface-subtle`    | `#DCEAEF` | `oklch(92.8% 0.016 221)` | utledet                   |
| `on-surface`        | `#242322` | `oklch(25.7% 0 0)`       | koksgrå, NGF-profilen     |
| `text-muted`        | `#4A5761` | `oklch(44.9% 0.023 241)` | utledet                   |
| `text-subtle`       | `#333F48` | `oklch(36.1% 0.022 241)` | skifer, golfforbundet.no  |
| `primary`           | `#333F48` | `oklch(36.1% 0.022 241)` | skifer, golfforbundet.no  |
| `on-primary`        | `#FFFFFF` | `oklch(100.0% 0 0)`      |                           |
| `primary-hover`     | `#25303B` | `oklch(30.4% 0.025 249)` | Pantone 432               |
| `primary-active`    | `#1B242D` | `oklch(25.6% 0.021 249)` | utledet                   |
| `primary-soft`      | `#C9DEE4` | `oklch(88.7% 0.024 217)` | isblå, golfforbundet.no   |
| `on-primary-soft`   | `#242322` | `oklch(25.7% 0 0)`       |                           |
| `accent`            | `#8CD0E5` | `oklch(82.0% 0.074 219)` | himmelblå, Pantone 630    |
| `on-accent`         | `#242322` | `oklch(25.7% 0 0)`       |                           |
| `accent-hover`      | `#74C2DA` | `oklch(77.2% 0.084 220)` | utledet                   |
| `accent-active`     | `#5FB3CD` | `oklch(72.4% 0.090 220)` | utledet                   |
| `border`            | `#ACBFC6` | `oklch(79.2% 0.023 222)` | utledet                   |
| `border-strong`     | `#9AAAB3` | `oklch(72.8% 0.022 232)` | utledet                   |
| `border-control`    | `#74828C` | `oklch(59.9% 0.022 239)` | utledet                   |
| `focus`             | `#315BCE` | `oklch(51.1% 0.184 265)` | uendret                   |
| `disabled`          | `#E4EBEE` | `oklch(93.6% 0.009 225)` | utledet                   |
| `on-disabled`       | `#76838C` | `oklch(60.2% 0.021 238)` | utledet                   |
| `success`           | `#1D6A3E` | `oklch(46.6% 0.103 154)` | uendret                   |
| `success-soft`      | `#E5F1E9` | `oklch(94.7% 0.017 157)` | uendret                   |
| `warning`           | `#8A5A13` | `oklch(50.9% 0.102 71)`  | uendret                   |
| `warning-soft`      | `#F8EFD9` | `oklch(95.3% 0.031 88)`  | uendret                   |
| `error`             | `#A43E35` | `oklch(50.4% 0.137 28)`  | uendret                   |
| `error-soft`        | `#F7E8E5` | `oklch(94.2% 0.017 31)`  | uendret                   |
| `info`              | `#2F6973` | `oklch(48.6% 0.062 210)` | uendret                   |
| `info-soft`         | `#E3EFF1` | `oklch(94.4% 0.013 209)` | uendret                   |
| `ai`                | `#405CF5` | `oklch(55.1% 0.229 269)` | uendret                   |
| `on-ai`             | `#FFFFFF` | `oklch(100.0% 0 0)`      | uendret                   |
| `ai-soft`           | `#E9ECFF` | `oklch(94.6% 0.026 279)` | uendret                   |
| `on-ai-soft`        | `#2F43BD` | `oklch(45.0% 0.191 270)` | uendret                   |
| `sidebar`           | `#333F48` | `oklch(36.1% 0.022 241)` | skifer, golfforbundet.no  |
| `sidebar-raised`    | `#414E59` | `oklch(41.7% 0.025 244)` | utledet                   |
| `sidebar-border`    | `#5B6873` | `oklch(51.0% 0.024 244)` | utledet                   |
| `on-sidebar`        | `#FFFFFF` | `oklch(100.0% 0 0)`      |                           |
| `on-sidebar-muted`  | `#C9DEE4` | `oklch(88.7% 0.024 217)` | isblå                     |
| `on-sidebar-subtle` | `#E9F2F4` | `oklch(95.5% 0.010 213)` |                           |
| `level-1`           | `#30B566` | `oklch(68.4% 0.161 152)` | uendret                   |
| `level-2`           | `#1D9BD7` | `oklch(65.3% 0.134 236)` | uendret                   |
| `level-3`           | `#E0592A` | `oklch(63.3% 0.179 38)`  | uendret                   |
| `flag-deadline`     | `#1D6FB8` | `oklch(53.2% 0.137 250)` | uendret verdi, nytt token |
| `flag-practice`     | `#176B3A` | `oklch(46.7% 0.111 153)` | uendret verdi, nytt token |
| `flag-milestone`    | `#C4512A` | `oklch(57.9% 0.157 38)`  | uendret verdi, nytt token |
| `flag-completion`   | `#6B4FA3` | `oklch(49.7% 0.131 297)` | uendret verdi, nytt token |
| `brand-red`         | `#C40044` | `oklch(52.2% 0.209 14)`  | skjoldrødt, NGF-logoen    |
| `brand-gold`        | `#B59E5C` | `oklch(70.5% 0.090 91)`  | gullrammen, NGF-logoen    |

Kontrastløft 15.12.2026 (retning «skoggrønn meny»): mørkere tekst, synlige kanter (`border` 1,9:1 mot `surface`), tydelig forskjell mellom `canvas` og `surface`, og en mørk sidemeny (`sidebar`) som rammer inn arbeidsområdet. Kanter bærer strukturen; skygger er bare en svak forankring. `level-1` til `level-3` er faste nivåmerker for Trener 1, 2 og 3 og brukes alltid sammen med tekst.

Palett E 17.12.2026 (retning «golfforbundet.no»): skoggrønt er byttet ut med fargene Norges Golfforbund bruker på nett. Skifer, isblå og himmelblå er målt på golfforbundet.no; himmelblå er Pantone 630 og koksgrå er profilens egen. Hex er normativ verdi fordi `tokens.css` og kontrasttesten leser hex; OKLCH-kolonnen er avledet av hex. «Utledet» betyr at fargen ikke finnes på nettsiden og er laget i samme tone. Kantene holder nivået fra kontrastløftet (`border` 1,9:1 mot `surface`, `border-control` minst 3:1 mot alle tre flater).

`canvas` er en lys isblå arbeidsbakgrunn, mens `surface` løfter konkrete oppgaver og data uten hard kontrast. `on-surface` er koksgrå fremfor rent svart og bærer all primærtekst; `text-muted` brukes bare for støttetekst som fortsatt må møte WCAG 2.2 AA. `primary` er skifer og bærer struktur: sekundærknapp, fullførte steg, fremdrift og sidemeny. `accent` er himmelblå og brukes bare på to ting: sidens hovedhandling og valgt menypunkt. Statusfarger brukes med ikon og tekst, aldri alene. `ai` er en avgrenset funksjonsfarge for Datapilot og AI-generert innhold; den er aldri generell dekor eller fokusfarge.

**Himmelblå er flate, aldri tekst.** `accent` har 1,7:1 mot hvit og 1,2:1 mot `primary-soft`. Den brukes derfor bare som fylt flate med `on-accent` tekst, og hovedknappen får alltid 1,5 px kant i `primary` så den også skilles fra isblå flater.

**Skjoldfargene står i rammen, aldri i arbeidet** (vedtatt 18.12.2026). Rødt og gull er målt i `public/ngf-skjold.png` og brukes bare her:

- `brand-red`: logoen og skjoldlinjen øverst i skallet (3 px, `brand-line`) og på forsiden (4 px).
- `brand-gold`: 1 px strek under logoen i sidemenyen.

Rødt er aldri knapp, lenke, fokusring, valgt menypunkt, status, flagg, nivå eller graf, og står aldri i samme flate som `error` (1,03:1 mellom dem, så de skilles på plass, ikke farge). Rødt har bare 1,8:1 mot skifer og legges derfor ikke som markør i sidemenyen. Gull har 4,1:1 mot skifer, men 2,7:1 mot hvit, så gull står alltid på skifer. Marine fra skjoldet brukes ikke.

**Flagg og nivå deler fargefamilier.** `flag-practice` er grønn som `level-1` og `flag-milestone` oransje som `level-3`. De skilles på form: kategori er alltid et flagg, nivå er alltid et merke med tekst. `level-1` til `level-3` er uendret fordi de deles med pensumsiden.

## Typography

Titillium Web er eneste standardfamilie, den samme skriften som golfforbundet.no bruker. Store overskrifter settes i normal vekt og får tyngden fra størrelsen, slik nettsiden gjør; brødtekst har romslig linjehøyde for lengre læringsinnhold. `eyebrow` brukes ikke over overskrifter; tokenet står igjen for korte etiketter i grafikk. `data` trenger ingen egen tallinnstilling: sifrene i Titillium Web er like brede i alle tre vekter. Minimum lesbar brødtekst er 16 px på mobil; 13 px er forbeholdt kort metadata.

**Tre vekter, ingen andre.** Titillium Web lastes i 400, 600 og 700. Verdier imellom finnes ikke i skriften og skal ikke stå i CSS: 450 og 500 blir 400, 550 og 650 blir 600, 720 til 850 blir 700.

**Ingen tett sperring.** Titillium Web er smal fra før. `letter-spacing` under −0,01 em brukes ikke.

| Stil      | Størrelse | Vekt | Linjehøyde | Bokstavavstand |
| --------- | --------: | ---: | ---------: | -------------: |
| `display` |     48 px |  400 |        1.0 |       −0.01 em |
| `h1`      |     36 px |  400 |       1.08 |       −0.01 em |
| `h2`      |     28 px |  600 |       1.16 |         normal |
| `h3`      |     18 px |  600 |       1.35 |         normal |
| `body-lg` |     18 px |  400 |        1.6 |         normal |
| `body`    |     16 px |  400 |        1.6 |         normal |
| `body-sm` |     14 px |  400 |       1.55 |         normal |
| `label`   |     13 px |  600 |       1.35 |         normal |
| `eyebrow` |     12 px |  700 |        1.3 |      +0.065 em |
| `data`    |     16 px |  600 |        1.3 |         normal |
| `button`  |     15 px |  700 |        1.2 |         normal |
| `caption` |     13 px |  400 |       1.45 |         normal |

```css
--font-ui:
  "Titillium Web", "Avenir Next", "Segoe UI", Helvetica, Arial, sans-serif;
```

## Layout

Desktop bruker et fast sidefelt på 228–240 px, et verktøyfelt på 68–72 px og et 12-kolonners arbeidsområde. Hovedoppgaven bruker normalt åtte kolonner og kontekstflaten fire, med 28–32 px mellomrom; underseksjoner følger samme akser. Ytre innholdsbredde er maksimalt 1280 px, med 32–64 px sidepadding og 32 px kortpadding. På mobil blir neste handling det første operative elementet, mens sekundær status følger under i én kolonne. Alle interaktive mål er minst 44 × 44 px, og faste flater må reservere plass for safe areas.

### Spacing

| Token         | Verdi |
| ------------- | ----: |
| `micro`       |  4 px |
| `tight`       |  8 px |
| `compact`     | 12 px |
| `default`     | 16 px |
| `comfortable` | 24 px |
| `spacious`    | 32 px |
| `section`     | 48 px |
| `page`        | 64 px |
| `hero`        | 96 px |

## Elevation & Depth

Systemet er nesten flatt og skaper dybde med hvit flate, `border` og svært myke koksgrå-tonede skygger. Standardkort bruker et lagdelt par — `0 1px 2px rgba(36, 35, 34, 0.04), 0 8px 24px rgba(36, 35, 34, 0.05)` — der den korte skyggen forankrer kanten og den lange gir luft. Interaktive kort kan løftes til `0 2px 4px rgba(36, 35, 34, 0.05), 0 12px 32px rgba(36, 35, 34, 0.08)` med maks 1 px translateY på hover (180 ms, ease-out; deaktiveres ved redusert bevegelse). Flytende menyer kan bruke `0 16px 40px rgba(36, 35, 34, 0.08)`. Alle kombineres med en 1 px kant, slik at informasjonen fortsatt har struktur når skygger ikke oppfattes. Innvendige seksjoner bruker kun tonet bakgrunn eller skillelinje. Harde skygger, glass, glow og flere stablede elevasjonsnivåer er ikke tillatt.

## Shapes

| Token     |  Verdi | Bruk                               |
| --------- | -----: | ---------------------------------- |
| `none`    |   0 px | tabell og strukturell kant         |
| `control` |   8 px | knapp og navigasjon                |
| `field`   |  10 px | inndata                            |
| `inner`   |  12 px | innvendig flate og ikonflis        |
| `surface` |  16 px | hovedflate og kort                 |
| `pill`    | 999 px | korte statuser og progresjonslinje |

Outline-ikoner bruker konsekvent strek og uten dekorative sportsmotiver. Pillradius er reservert for korte statuser og må aldri bli standardformen for knapper, kort eller navigasjon.

## Components

### `button-primary`

- 48 px høy, 8 px radius, `accent` flate med `on-accent` tekst og 1,5 px kant i `primary`.
- Fargene hentes fra `action`-tokenene, som peker på `accent`. Skal hovedknappen bli skifer, byttes de fem `action`-linjene i `tokens.css` og ingenting annet.
- Padding: 12 px × 24 px.
- Sidens ene dominante handling.
- Hover `accent-hover`, active `accent-active`, disabled `disabled` / `on-disabled`.
- Fokus: 3 px `focus` med 3 px offset.

### `button-secondary`

- 48 px høy, 8 px radius, hvit flate og 1 px `primary`-kant.
- Brukes til støttende og reversible handlinger.
- To fylte knapper skal ikke konkurrere i samme region.

### `input`

- 48 px høy, 10 px radius, 12 × 16 px padding.
- Tydelig etikett, hjelpetekst og kant.
- Feil kombinerer feiltekst, ikon, `error`-kant og `error-soft` flate.

### `nav-item`

- 44 px høy og 8 px radius; tekstfarge `on-sidebar` på `sidebar`, vekt 600.
- Pek: `sidebar-raised`. Aktiv tilstand: `accent` / `on-accent`, vekt 700. Fokusring i `on-sidebar`.
- Hoveddestinasjoner holdes stabile og synlige.

### `course-context`

- Kompakt boks øverst i sidefeltet med kursnavnet.
- `surface-subtle` bakgrunn, 1 px `border`, 10 px radius.
- Gir stabil kurskontekst uten å konkurrere med navigasjonen.

### `timeline`

- Horisontalt spor øverst i kursvisningen: samlinger (runde punkter) og
  innleveringsfrister (avrundet kvadrat) sortert på dato.
- Gjennomført: fylt `primary` med hake. Kommer: hvit flate med kantlinje.
  Forfalt: `warning-soft` flate, `warning` kant og teksten «Forfalt» — aldri
  farge alene.
- «Du er her»-markør: 2 px stiplet `primary`-linje med versal etikett på
  dagens posisjon; skjermlesere får dagens dato som tekst og
  `aria-current="step"` på neste kommende hendelse.
- Krav vises som flagg med én farge per type: `flag-deadline` (innlevering),
  `flag-practice` (praksis), `flag-milestone` (prøve) og `flag-completion`
  (pensum). Fargen står alltid sammen med tekst. Etiketten «Forfalt» vises
  ikke på flagg (vedtatt 16.12.2026).
- Hvert punkt er en lenke: frist går til aktiviteten, samling til
  samlingsraden lenger ned på siden. Overflyt ruller horisontalt med
  bevart fokusring.

### `diploma`

- Diplomet er NGF sin egen mal per nivå (`public/diplomas/trener-1/2/3.jpg`, A4, 200 ppi). Portalen legger bare på navn og dato. Malen redesignes ikke og får ingen portalfarger.
- PDF-en lages automatisk av `generate-diploma.ts` når læringsløpet er fullført. Navnet står over streken (Helvetica Bold 21 pt, krymper til 14 pt), datoen under «Dato:» (13 pt).
- «Mine diplomer» viser samme mal med navn og dato på samme sted, som en forhåndsvisning av PDF-en. Ved siden av står kurs, fullføringsdato, diplomnummer og én hovedknapp «Last ned».
- Bytter NGF malen, økes `CURRENT_DIPLOMA_TEMPLATE_VERSION` så eksisterende diplomer lages på nytt.

### `diploma-card`

- Vises på studentens hjem når kurset er fullført: suksess-tonet ikonflis,
  kurs, fullføringsdato, diplomnummer og én primærknapp «Last ned».

### `card`

- Representerer én selvstendig oppgave eller kontekst, ikke hvert avsnitt.
- Hvit flate, 16 px radius og 32 px padding.
- Standard border og myk kortskygge.

### `next-step` (neste-steg-/kø-hero)

- Sidens ene dominante handlingskort: `primary-soft` flate, 1 px `border`,
  16 px radius og kortskygge — aldri mørk/invertert flate.
- Koksgrå tittel og høyst én linje `text-subtle`. Ingen eyebrow.
- Én fylt hovedknapp (`button-primary`); dominansen kommer fra størrelse og at
  dette er flatens eneste fylte knapp. Himmelblå skiller seg lite fra isblå
  flate, så knappen bæres her av skiferkanten.
- Brukes for studentens «Anbefalt neste steg» og lærerens «N til oppfølging».

### `fold`

- `details.nivaa-fold`: lukket kort med overskrift og pil, for skjemaer og detaljer man sjelden trenger.
- Overskriften er ett til tre ord. Aldri en advarsel eller feil inne i en lukket flate.

### `status`

- Kort pill med 4 × 12 px padding.
- Pågår: `primary-soft` / `on-primary-soft`.
- Frist nærmer seg: `warning-soft` / `warning`.
- Krever handling: `error-soft` / `error`.
- Alltid ikon eller form, tekst og farge.
- Brukes bare når statusen krever noe eller forteller noe nytt.

### `progress`

- 6 px høy, full avrunding.
- Track: `primary-soft`; fill: `primary`.
- Totalprogresjon vises i prosent. Enkeltmoduler vises som `7 av 11`, timer eller vurderingsstatus.

### AI

- Bruk `ai` bare i Datapilot og AI-generert innhold.
- Vis aktive filtre, definisjon, datakilde og at resultatet er skrivebeskyttet.
- AI skal ikke tolke prestasjon eller risiko i Trenerutdanningsportalen.

## Do's and Don'ts

### Do

- Prioriter én konkret neste handling over analyse og pynt.
- Bruk de samme gridaksene på tvers av student, kurslærer og admin.
- La hvite flater, tynne kanter og koksgrå typografi bære premiumfølelsen.
- Vis status med ikon, tekst og farge; forklar hva brukeren kan gjøre videre.
- Bruk Treningspuls kun som en kort, guidet onboardinglinje.

### Don't

- Ikke bygg bento-mosaikker eller «kortsuppe» av alle måltall.
- Ikke bruk gradients, glassmorphism, glow eller harde skygger.
- Ikke bruk tykke sidekanter (border-left/right > 1 px) som aksent på kort
  eller varsler; callouts bruker full 1 px statuskant, `field`-radius og
  `*-soft` flate.
- Ikke bruk sirkulære prosentdiagrammer, streaks eller konkurrerende gamification.
- Ikke bruk golfbilder, flaggdekor eller andre idrettsklisjeer som systemgrafikk.
- Ikke overbruk piller, himmelblått eller flere like sterke hovedknapper.
- Ikke bruk himmelblå som tekst, lenke eller ikon på lys flate.
- Ikke bruk marine, rød eller gull fra den fargede NGF-logoen.

## Anvendelse i Trenerutdanningsportalen

- Studentens neste aktivitet er sidens dominante handling.
- Lærerens arbeidskø er viktigere enn generelle statistikkort.
- Administratorens avvik og nødvendige handlinger kommer før rapporttall.
- Rød, gul og grønn fremdrift følger lærerens plan og vises med ord og symbol.
- Trener 1-kurssteder kan ekspanderes og kollapses i den faste sidemenyen.
- Profil og deltakeroversikt følger 8/4-gridet: operativ progresjon til venstre, oppfølging og kontekst til høyre.
