---
version: alpha
name: Trenerutdanningens designsystem
description: Et rolig og presist designsystem for trenerutdanning, forankret i én tydelig neste handling og premium materialitet.
source: https://designsystemet.no (1.26.0), tema i portal/designsystemet.config.json
adopted_for: Trenerutdanningsportalen i norsk golf
---

# Trenerutdanningens designsystem

## Status og kilde

Portalen bygger på [Designsystemet.no](https://designsystemet.no), det åpne designsystemet fra Digdir. Besluttet av Sivert 2. januar 2027 («Full overgang»). Alt som står her gjelder foran Designsystemets egne råd.

- Alle komponentene i alle tilstander står på `/design-system` i portalen. Det som ikke står der, finnes ikke.
- Tabellstilen fra 24. desember 2026 (hvit flate, tynne linjer, skoggrønn meny) gjelder fortsatt. Designsystemet gir formen på knapper, felt, statuser, meldinger og tabeller.
- Sider som ikke er flyttet ennå: innlogging, personvern, brukere, import, nytt kurs og påminnelser. De bygges om i januar 2027 og flyttes etterpå. Lista står i `NOT_MOVED` i vakten og skal bare bli kortere.

### Slik henger det sammen

| Lag            | Fil                                           | Hva                                                                            |
| -------------- | --------------------------------------------- | ------------------------------------------------------------------------------ |
| Tema           | `portal/designsystemet.config.json`           | Farger, skrift og radius. Bygg med `pnpm theme:build`.                         |
| Designsystemet | `@digdir/designsystemet-css`                  | Komponentene, bare som stil. Ingen ekstra kode i nettleseren.                  |
| Tilpasning     | `portal/src/components/ui/designsystemet.css` | Det temaet ikke dekker, helst som deres egne variabler.                        |
| Portalens navn | `portal/src/components/ui/tokens.css`         | `--nivaa-*` peker til fargene i temaet.                                        |
| Komponenter    | `portal/src/components/ui/`                   | `Button`, `Field`, `Notice`, `Status`, `Progress`, `Skeleton`, `ContactLinks`. |
| Sider          | `*.module.css`                                | Bare plassering: kolonner, bredde og avstand.                                  |

Rekkefølgen er satt med CSS-lag i `portal/src/app/styles.css`, så en ny versjon av Designsystemet aldri slår portalens tilpasninger.

### Regler som testes

`portal/tests/unit/ui/design-system-guard.test.ts` feiler når noen bryter dem:

- Skjemafelt kommer bare fra `components/ui/Field`. En side skriver aldri `<input>`, `<select>` eller `<textarea>` selv, og gir aldri et felt ramme, farge eller skrift.
- Tabeller har `ds-table`, sammenslåtte deler har `ds-details`, og meldinger er `Notice`.
- Farger skrives aldri som hex utenfor temaet og `tokens.css`.
- Skriftstørrelser, avstander og bruddpunkter kommer fra skalaen. Et unntak må ha en skriftlig grunn.

`design-system-docs.test.ts` ved siden av feiler når denne fila eller `/design-system` ikke stemmer med koden. `tests/e2e/accessibility.spec.ts` feiler på ethvert WCAG 2.2 AA-funn på menysidene.

Trenger du noe som ikke finnes: legg det til i `components/ui`, vis det på `/design-system`, og bruk det så.

## Overview

Nivå er et arbeidsverktøy for studenter, kurslærere og særforbund som samler læring, samlinger, klubbpraksis og vurdering. Det skal føles rolig, presist og umiddelbart forståelig i daglig bruk: hvit flate, tabeller og lister man kan lese nedover, én tydelig hovedknapp, og detaljene ett klikk inn.

## Minimal tekst

Vedtatt 22. desember 2026 (Sivert): portalen skal ha minst mulig tekst i knappene og være ryddig. Mer informasjon får man ett klikk inn.

- **Knapper har ett eller to ord:** «Send», «Lagre», «Åpne», «Last ned». Hele meningen står i `aria-label` eller `nivaa-sr-only`, og den synlige teksten er med i navnet.
- **En listerad er tittel, nødvendig status og pil.** Dato, sted, forklaring og filer står på siden bak raden. Hele raden er knappen (`nivaa-row-button`).
- **Rader og bokser med navn er klikkbare i hele flaten** (Sivert 29.12.2026), aldri bare navnet. Navn har ikke understrek, og hele raden får `surface-subtle` når man peker på den. Bruk `nivaa-click-row` på raden og `nivaa-click-link` på lenken når raden også har egne knapper, ellers `nivaa-row-button`.
- **Handlinger i en rad er like knapper:** «Flytt til» og «Merk sluttet» har samme ramme, aldri én lenke og én knapp.
- **Ingen undertitler eller versale etiketter** over overskriften. Kursnavnet står én gang, øverst i skallet.
- **Status vises bare når den krever noe.** «I rute», «Aktiv» og lignende står kun for skjermlesere.
- **Tomme deler vises ikke.** Er hele siden tom, holder én kort setning.
- **Det man sjelden trenger, ligger i `ds-details`,** en lukket flate med tittel og pil.
- **Dette skal aldri kortes bort:** feilmeldinger med hva man gjør videre, advarsler før noe som ikke kan angres, frister og tilbakemeldinger. Hjelpesidene bærer de lange forklaringene.

### Mål som måles

`node scripts/maal-regler.mjs` (i `portal/`) går gjennom sidene for alle roller mot en lokal kopi og teller brudd. Kjør den før en utrulling som endrer utseendet.

- Knapper har ett eller to ord. Trenger skjermleseren mer, ligger det i `nivaa-sr-only`.
- Én hovedknapp per side, synlig uten å rulle. I et skjema med flere felt står den etter siste felt.
- Rader er 44 til 56 px på PC.
- Lenker som står alene, bruker `nivaa-text-link` og har ikke understrek. Lenker inne i en setning har det.
- Trykkflater er minst 44 px høye på mobil for deltaker og kurslærer.
- Er noe i en liste blandet, merkes det som kreves («Krav»), ikke det som er valgfritt.

Den som følger og godkjenner praksisen heter «kontaktperson» på alle nivåer (Sivert 30.12.2026). Klubbens kontakt ved påmelding heter «klubbkontakt».

- Hver menyside hos deltaker og kurslærer viser høyst 40 ord før noe er åpnet. Rader i lister og tabeller telles for seg, med samme grense. Hjelp viser spørsmålene; svaret ligger ett klikk inn. Prøve: `node tests/proever/ord-per-side.mjs`.
- Festet beskjed står øverst på Hjem, så den synes uten rulling på mobil.

### Samme svar overalt

Vedtatt 30. desember 2026 (mål 1). Deltakeren, kurslæreren og administratoren skal lese det samme om én deltaker.

- **Ett sted regner ut svaret.** «Neste steg» kommer fra `features/studieplan/next-step.ts`, tallene for pensum, praksis, eksamen, oppmøte og krav fra `features/studieplan/answers.ts`, og statusen fra `features/pace/participant-status.ts`. En side formaterer aldri sitt eget tall.
- **Siden merker svaret** med `svarProps` (`data-svar`). Prøven `node tests/proever/samme-svar.mjs` leser merkene på alle sidene for alle påmeldinger og feiler ved én motsigelse eller én blindvei.
- **Deltakeren ser samme status som kurslæreren,** med egne ord: «I rute», «Litt bak», «Bak planen». «Må følges opp» er kurslærerens ord.
- **Diplom betyr fullført overalt.** Har deltakeren fullført kurset, står alle kravene som «Fullført» hos alle roller, også når det er lagt til pensum etterpå.
- **Ingen blindveier.** Menyen og Hjelp lenker bare til sider leseren har. Den som har fullført, kan lese og laste ned sine egne eksamener, men ikke levere.

Gamle ord står i `portal/scripts/gamle-ord.mjs`. Testen `tests/unit/words/old-words.test.ts` feiler hvis et av dem kommer tilbake i tekst, adresser eller demodata.

## Colors

| Token               | Verdi     | OKLCH                    |
| ------------------- | --------- | ------------------------ |
| `canvas`            | `#FFFFFF` | `oklch(100.0% 0.000 0)`  |
| `surface`           | `#FFFFFF` | `oklch(100.0% 0.000 0)`  |
| `surface-subtle`    | `#F2F5ED` | `oklch(96.6% 0.011 123)` |
| `on-surface`        | `#133329` | `oklch(29.3% 0.042 170)` |
| `text-muted`        | `#52635A` | `oklch(48.3% 0.025 162)` |
| `text-subtle`       | `#2C473D` | `oklch(37.3% 0.037 169)` |
| `primary`           | `#1F5C46` | `oklch(42.9% 0.073 166)` |
| `on-primary`        | `#FFFFFF` | `oklch(100.0% 0.000 0)`  |
| `primary-hover`     | `#174A38` | `oklch(36.9% 0.063 166)` |
| `primary-active`    | `#10332A` | `oklch(29.2% 0.044 174)` |
| `primary-soft`      | `#E4EBE1` | `oklch(93.2% 0.015 136)` |
| `on-primary-soft`   | `#133329` | `oklch(29.3% 0.042 170)` |
| `accent`            | `#E0A83E` | `oklch(76.6% 0.136 80)`  |
| `on-accent`         | `#133329` | `oklch(29.3% 0.042 170)` |
| `accent-hover`      | `#D59A2B` | `oklch(72.5% 0.138 78)`  |
| `accent-active`     | `#C78C1F` | `oklch(68.2% 0.134 77)`  |
| `border`            | `#D8E1D6` | `oklch(90.0% 0.018 140)` |
| `border-strong`     | `#B4C3B2` | `oklch(80.1% 0.029 142)` |
| `border-control`    | `#697D77` | `oklch(57.2% 0.025 175)` |
| `focus`             | `#133329` | `oklch(29.3% 0.042 170)` |
| `disabled`          | `#EAF0E7` | `oklch(94.8% 0.014 135)` |
| `on-disabled`       | `#697D77` | `oklch(57.2% 0.025 175)` |
| `success`           | `#1B513D` | `oklch(39.3% 0.067 165)` |
| `success-soft`      | `#D3ECDA` | `oklch(92.0% 0.036 154)` |
| `warning`           | `#6D4A05` | `oklch(43.7% 0.089 77)`  |
| `warning-soft`      | `#FBE7B8` | `oklch(93.3% 0.065 88)`  |
| `error`             | `#8C2F1D` | `oklch(44.0% 0.130 33)`  |
| `error-soft`        | `#F9DCD4` | `oklch(91.6% 0.034 36)`  |
| `info`              | `#26576B` | `oklch(43.2% 0.062 228)` |
| `info-soft`         | `#D9EAF1` | `oklch(92.6% 0.020 224)` |
| `ai`                | `#405CF5` | `oklch(55.1% 0.229 269)` |
| `on-ai`             | `#FFFFFF` | `oklch(100.0% 0.000 0)`  |
| `ai-soft`           | `#E9ECFF` | `oklch(94.6% 0.026 279)` |
| `on-ai-soft`        | `#2F43BD` | `oklch(45.0% 0.191 270)` |
| `sidebar`           | `#10332A` | `oklch(29.2% 0.044 174)` |
| `sidebar-raised`    | `#28473E` | `oklch(37.1% 0.040 173)` |
| `sidebar-border`    | `#3D5B51` | `oklch(44.4% 0.039 172)` |
| `on-sidebar`        | `#FFFFFF` | `oklch(100.0% 0.000 0)`  |
| `on-sidebar-muted`  | `#C3D3C8` | `oklch(85.2% 0.023 156)` |
| `on-sidebar-subtle` | `#E4EBE1` | `oklch(93.2% 0.015 136)` |
| `level-1`           | `#30B566` | `oklch(68.4% 0.161 152)` |
| `level-2`           | `#1D9BD7` | `oklch(65.3% 0.134 236)` |
| `level-3`           | `#E0592A` | `oklch(63.3% 0.179 38)`  |
| `flag-deadline`     | `#1D6FB8` | `oklch(53.2% 0.137 250)` |
| `flag-practice`     | `#176B3A` | `oklch(46.7% 0.111 153)` |
| `flag-milestone`    | `#C4512A` | `oklch(57.9% 0.157 38)`  |
| `brand-red`         | `#C40044` | `oklch(52.2% 0.209 14)`  |
| `brand-gold`        | `#B59E5C` | `oklch(70.5% 0.090 91)`  |

Tabellstilen 24.12.2026 (Sivert): hvit, flat arbeidsflate med tynne skillelinjer, skoggrønn meny og én grønn hovedknapp. Den avløser palett E (golfforbundet.no). Verdiene kommer fra temaet; endre dem i `designsystemet.config.json`, bygg temaet og oppdater tabellen. Kontrasttesten leser temaet.

- `canvas` og `surface` er begge hvite. `surface-subtle` er pek, åpen rad og overskriftsrad for en gruppe.
- `on-surface` er mørkt grønnsvart blekk for all primærtekst, fremdriftslinjer og **valgte** knapper i en gruppe. `text-muted` er støttetekst og møter WCAG 2.2 AA.
- `primary` er skoggrønn og er forbeholdt hovedknappen, fullførte steg og avkryssing. Et valgt filter er aldri grønt, så det ikke forveksles med hovedknappen.
- `accent` er gull. Den brukes bare på mørk grønn meny: ikonet på valgt punkt, og valget i demobryteren og menyen på mobil. Aldri som tekst på hvitt. Unntak: seglet og rammen på et utstedt diplom på deltakerens Hjem.
- `border` er skillelinjer. `border-control` står rundt alt man kan skrive i eller slå av og på, og har minst 3:1 mot alle flater.
- Statusfarger brukes med ikon og tekst, aldri alene. `ai` er forbeholdt AI-generert innhold.
- Rødt og gult fra NGF-skjoldet finnes bare i selve logoen. Skjoldlinjene i rammen er fjernet.

**Flagg og nivå deler fargefamilier.** `flag-practice` er grønn som `level-1` og `flag-milestone` oransje som `level-3`. De skilles på form: kategori er alltid et flagg, nivå er alltid et merke med tekst. `level-1` til `level-3` er uendret fordi de deles med pensumsiden.

**Læringsløpet på deltakerens Hjem (Sivert 29.12.2026).** Figuren på Hjem heter «Læringsløp» og fylles ut fram til diplomet: ett krav per rad (samlinger, pensum, praksis, eksamen), ett steg per rute. Gjort er grønn rute med hake, gjenstår er stiplet. Praksis er timer og vises som én stolpe med prosent. Raden er lenken til kravet. Siden Læringsløp viser de samme kravene, se neste avsnitt. Rekkefølgen på Hjem er «Kommende frister» (dato på hver oppgave), «Neste steg» med sidens ene hovedknapp, og så figuren. Alle bruker hele bredden, og figuren har to krav ved siden av hverandre på bred skjerm. Flaten bak er `primary-soft` helt ut til kantene.

**Læringsløp og Pensum er én side (Sivert 29.12.2026).** «Det skal være enkelt å se hva som må gjøres, og være enkelt når alt er fullført.» Studentmenyen har derfor ikke noe eget Pensum. Øverst står «Neste steg» med sidens ene hovedknapp. Under står ett krav per rad i rekkefølgen pensum, praksis, oppmøte og eksamen, med haken til venstre og tallet stort til høyre. Alle radene er lukket fra start. Pensum åpnes til temaer. Et tema med flere moduler viser dem som nummererte sirkler annenhver side av en loddrett linje: grønn når modulen er gjort, tykk grønn ring på den neste. Et trykk på sirkelen viser kapitlene, «Les» og «Spørsmål». Et tema med én modul viser dette direkte. Når alt er fullført, blir feltet øverst mørkegrønt med «Alt er fullført» og diplomet. Kurslærerens Læringsløp har fortsatt kravene som store felt der tallet er det største på siden.

**Progresjon per krav på kurssiden (Sivert 29.12.2026).** Administrators deltakerliste har én kolonne per krav (samlinger, pensum, praksis, eksamen) med tallet og én rute per samling, pensumtema og eksamen. Fylt er gjort, tom gjenstår, rødt er ført fravær. Praksis er én stolpe. Boksen med navnet på hver rute kommer når man peker på feltet.

## Typography

Source Sans 3 bærer grensesnittet. Fraunces 600 brukes bare i `h1` og `h2` (sidens tittel og seksjonene). Navnet på en rad er alltid Source Sans 3, også når det er en overskrift i koden. Minste brødtekst er 16 px på mobil.

**Tre vekter, ingen andre.** Source Sans 3 lastes i 400, 600 og 700.

| Stil      | Størrelse | Vekt | Linjehøyde | Bokstavavstand |
| --------- | --------: | ---: | ---------: | -------------: |
| `display` |     40 px |  600 |        1.0 |       −0.01 em |
| `h1`      |     30 px |  600 |       1.08 |       −0.01 em |
| `title`   |     24 px |  600 |        1.2 |         normal |
| `h2`      |     20 px |  600 |       1.16 |         normal |
| `h3`      |     18 px |  600 |       1.35 |         normal |
| `body-lg` |     18 px |  400 |        1.6 |         normal |
| `body`    |     16 px |  400 |        1.6 |         normal |
| `body-sm` |     15 px |  400 |       1.55 |         normal |
| `label`   |     14 px |  600 |       1.35 |         normal |
| `micro`   |     12 px |  600 |        1.2 |         normal |
| `eyebrow` |     12 px |  700 |        1.3 |      +0.065 em |
| `data`    |     16 px |  600 |        1.3 |         normal |
| `button`  |     15 px |  600 |        1.2 |         normal |
| `caption` |     14 px |  400 |       1.45 |         normal |

```css
--font-ui: "Source Sans 3", "Segoe UI", Helvetica, Arial, sans-serif;
--font-display: Fraunces, Georgia, serif;
```

## Layout

Alle sider har samme ramme, satt ett sted i skallet: tittelen starter 28 px fra menyen og 24 px under topplinjen (16 px på mobil), og innholdet er høyst 1280 px bredt. En side setter ikke egen bredde eller sidemarg. Lesetekst holdes likevel på høyst 65–75 tegn per linje. Tittel, søk, filter og hovedknapp står på samme linje. Alle interaktive mål er minst 44 × 44 px, og faste flater må reservere plass for safe areas.

På telefon står menyen låst i bunnen på alle sider i skallet, også når telefonen er på tvers: fire faner og «Mer». Valgt fane vises med gull på ikon og tekst, uten egen flate. Ingen side får være bredere enn skjermen, og faste felt på en side (for eksempel lagrefeltet) legges over menyen med `--nivaa-bottom-nav`.

### Spacing

| Token         | Verdi |
| ------------- | ----: |
| `hair`        |  2 px |
| `micro`       |  4 px |
| `snug`        |  6 px |
| `tight`       |  8 px |
| `compact`     | 12 px |
| `default`     | 16 px |
| `comfortable` | 24 px |
| `spacious`    | 32 px |
| `section`     | 48 px |
| `page`        | 64 px |
| `hero`        | 96 px |

Tre avstander følger skjermbredden: `--nivaa-space-fluid` (24–56 px) over og under sider, `--nivaa-gutter` (16–56 px) og `--nivaa-gutter-narrow` (16–32 px) på sidene.

### Bruddpunkter

Oppsettet kan bare endre seg ved fire skjermbredder: `40rem` (640 px, telefon), `48rem` (768 px), `64rem` (1024 px, nettbrett) og `75rem` (1200 px). Alt annet stoppes av testen.

### Unntak

Et unntak fra skalaen skrives rett over verdien i stilarket, med grunnen: `/* unntak: … */`. Det finnes ingen i dag. Nye unntak skal Sivert godkjenne, og testen teller dem. Ber noen om noe som bryter med systemet, også Sivert, skal den som bygger først si hva det bryter med og foreslå en løsning innenfor systemet (Sivert 02.01.2027).

## Elevation & Depth

Systemet er flatt. Kort og lister har ingen skygge; strukturen kommer fra luft og skillelinjer. Bare det som ligger over siden (menyer og sidefeltet på smale skjermer) har skygge. Harde skygger, glass og glow er ikke tillatt.

## Shapes

| Token     |  Verdi | Bruk                               |
| --------- | -----: | ---------------------------------- |
| `none`    |   0 px | tabell og strukturell kant         |
| `control` |   8 px | knapp og navigasjon                |
| `field`   |  10 px | inndata                            |
| `inner`   |  10 px | innvendig flate og ikonflis        |
| `surface` |  12 px | hovedflate og kort                 |
| `pill`    | 999 px | korte statuser og progresjonslinje |

Outline-ikoner bruker konsekvent strek og uten dekorative sportsmotiver. Pillradius er reservert for korte statuser og må aldri bli standardformen for knapper, kort eller navigasjon.

## Components

### `Button`

- `ds-button` med `data-variant`: `primary` (fylt grønn), `secondary` (grønn kant) og `tertiary` (bare tekst). Minst 44 px høy, 8 px radius.
- `primary` er sidens ene dominante handling. Høyst én per side.
- `data-color="danger"` på det som sletter.
- I en tabellrad: `data-color="neutral"` og `data-density="compact"`. Den er 36 px på PC og 44 px på mobil.
- Lenker som er knapper, har samme klasse og `data-variant`.

### `Field`

- `TextField`, `TextareaField`, `SelectField` og `ChoiceField` (avkryssing og ett valg av flere).
- Ledetekst over feltet, hjelp (`hint`) og feil (`error`) under. Komponenten kobler dem til feltet for skjermlesere.
- 44 px høy, 8 px radius, kant i `border-control`. Feil har ikon, tekst og rød kant, og sier hva man gjør.
- `hideLabel` bare på søk og filtre som forklarer seg selv.
- `fieldClassName` plasserer feltet i skjemaet, aldri utseende.
- Unntak med egen form: svaralternativene i spørsmål og bryteren for oppmøte.

### `Notice`

- `ds-alert` med `tone`: `success`, `danger`, `warning` eller `info`. Ikonet tegnes av Designsystemet, så teksten har ikke «✓» eller «✕».
- Svar på noe brukeren gjorde. Feil på ett felt står ved feltet.

### `nav-item`

- 44 px høy og 8 px radius; tekstfarge `on-sidebar` på `sidebar`, vekt 600.
- Pek: `sidebar-raised`. Aktiv tilstand: `sidebar-raised` med ikonet i `accent`. Fokusring i `on-sidebar`.
- Hoveddestinasjoner holdes stabile og synlige.

### `course-context`

- Kompakt boks øverst i sidefeltet med kursnavnet.
- `surface-subtle` bakgrunn, 1 px `border`, 10 px radius.
- Gir stabil kurskontekst uten å konkurrere med navigasjonen.

### `timeline`

- Horisontalt spor øverst i kursvisningen: samlinger (runde punkter) og
  eksamensfrister (avrundet kvadrat) sortert på dato.
- Gjennomført: fylt `primary` med hake. Kommer: hvit flate med kantlinje.
  Forfalt: `warning-soft` flate, `warning` kant og teksten «Forfalt» — aldri
  farge alene.
- «Du er her»-markør: 2 px stiplet `primary`-linje med versal etikett på
  dagens posisjon; skjermlesere får dagens dato som tekst og
  `aria-current="step"` på neste kommende hendelse.
- Krav vises som flagg med én farge per type: `flag-deadline` (eksamen),
  `flag-practice` (praksis) og `flag-milestone` (prøve). Fargen står alltid sammen med tekst. Etiketten «Forfalt» vises
  ikke på flagg (vedtatt 16.12.2026).
- Neste samling har et fylt `primary`-skilt over linja med «Neste samling» og
  datoen. Antall dager igjen står under navnet.
  Løpet ender i «Fullført kurs» med datoen over, uten eget flagg.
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

- Brukes sparsomt: nøkkeltall, noe som haster og beskjeder. Aldri rundt en liste eller tabell.
- Hvit flate, 1 px `border`, ingen skygge.

### `table`

- Lista når man skal se flere samtidig: deltakere, eksamen, praksis, brukere.
- `ds-table` med `data-hover`. Ingen ytre ramme. Rader på 44–56 px med 1 px `border` under, kolonneoverskrift i `text-muted`.
- Overskrifter man kan sortere etter, er knapper med `aria-sort`. Designsystemet tegner pilen.
- Hele raden er klikkflaten. Navnet er knappen for tastatur og skjermleser.
- Klikk åpner et sidefelt til høyre med det bak tallene. Under 1200 px legger feltet seg over siden. Escape lukker og gir fokus tilbake.
- Statuskolonnen viser alle statuser, også «I rute», så fargene kan leses nedover. Dette er unntaket fra regelen i «Minimal tekst».
- På smal plass skjules de minst viktige kolonnene; tallene står fortsatt i sidefeltet.

### `filter`

- Søk og knappen «Filter» står ved tittelen. Valgene vises først når man trykker, og knappen viser hvor mange som er på.
- Valgt: `on-surface`-flate med hvit tekst.

### `next-step` (neste-steg-/kø-hero)

- Sidens ene dominante handlingskort: `primary-soft` flate, 1 px `border`,
  12 px radius — aldri mørk/invertert flate.
- Tittel og høyst én linje `text-subtle`. Ingen eyebrow.
- Én fylt hovedknapp (`button-primary`); dominansen kommer fra størrelse og at
  dette er flatens eneste fylte knapp.
- Brukes for studentens «Anbefalt neste steg» og lærerens «N til oppfølging».

### `fold`

- `details.ds-details`: lukket linje med pil og overskrift, for skjemaer og detaljer man sjelden trenger.
- Overskriften er ett til tre ord. Aldri en advarsel eller feil inne i en lukket flate.

### `status`

- `Status` gir `ds-tag` med ikon. I en tabell er alle like brede.
- Pågår: `primary-soft` / `on-primary-soft`.
- Frist nærmer seg: `warning-soft` / `warning`.
- Krever handling: `error-soft` / `error`.
- Alltid ikon eller form, tekst og farge.
- Brukes bare når statusen krever noe eller forteller noe nytt.

### `progress`

- 6 px høy, full avrunding.
- Track: `primary-soft`; fill: `on-surface`.
- Totalprogresjon vises i prosent. Enkeltmoduler vises som `7 av 11`, timer eller vurderingsstatus.

### AI

- Bruk `ai` bare i Datapilot og AI-generert innhold.
- Vis aktive filtre, definisjon, datakilde og at resultatet er skrivebeskyttet.
- AI skal ikke tolke prestasjon eller risiko i Trenerutdanningsportalen.

## Do's and Don'ts

### Do

- Prioriter én konkret neste handling over analyse og pynt.
- Bruk de samme gridaksene på tvers av student, kurslærer og admin.
- La hvit flate, tynne skillelinjer og god typografi bære uttrykket.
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
- Ikke sett ramme eller skygge rundt lister og tabeller.
- Ikke ha flere grønne hovedknapper på samme side.
- Ikke bruk gull som tekst eller ikon på lys flate.

## Anvendelse i Trenerutdanningsportalen

- Studentens neste aktivitet er sidens dominante handling.
- Lærerens arbeidskø er viktigere enn generelle statistikkort.
- Administratorens avvik og nødvendige handlinger kommer før rapporttall.
- Rød, gul og grønn fremdrift følger lærerens plan og vises med ord og symbol.
- Trener 1-kurssteder kan ekspanderes og kollapses i den faste sidemenyen.
- Profil og deltakeroversikt følger 8/4-gridet: operativ progresjon til venstre, oppfølging og kontekst til høyre.
