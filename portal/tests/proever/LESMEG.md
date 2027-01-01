# Prøvene for mål 1 og 2

Begge prøvene kjører mot en lokal kopi med demodata og nekter å starte mot
en database som ikke er lokal.

## Oppsett

1. `supabase start` og last demodataene i `supabase/demo/`.
2. Last de 189 oppdiktede deltakerne: `tests/proever/samme-svar-data.sql`
   (bare lokalt, aldri i demoen eller produksjon).
3. `pnpm build && pnpm start -p 3100` med `DEMO_MODE=true`.

## Mål 1: samme svar overalt

`node tests/proever/samme-svar.mjs`

Sammenligner «Neste steg», status og tallene for pensum, praksis, eksamen,
oppmøte og krav på Hjem, Læringsløp og undersidene hos deltakeren, og i
lista og på deltakersiden hos kurslærer og administrator. Hver side merker
svaret med `data-svar` (se `src/features/studieplan/answers.ts`). Prøven
feiler ved én motsigelse eller én blindvei.

## Mål 2: høyst 40 ord

`node tests/proever/ord-per-side.mjs`

Teller synlige ord på hver menyside hos deltaker og kurslærer, på pc og
mobil, før noe er åpnet. Rader i lister og tabeller telles for seg, med
samme grense. Prøven sjekker også at festet beskjed synes på første skjerm
på mobil, og at menyen på mobil har høyst fem punkter.
