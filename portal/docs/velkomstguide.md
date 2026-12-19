# Velkomstguiden

Første gang en bruker kommer inn i portalen med en rolle, får hen tilbud om
en kort rundtur. Tilbudet kan avslås, rundturen kan avsluttes når som helst,
og knappen «Rundtur» øverst på siden åpner den igjen.

Kode: `src/components/guide/PortalGuide.tsx` (oppførsel) og
`src/features/guide/steps.ts` (tekstene per rolle).

## Hva gullstandarden sier, og hva vi gjorde

| Funn                                                                                                                     | Kilde                             | I portalen                                                                                                                                                                                                                                     |
| ------------------------------------------------------------------------------------------------------------------------ | --------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Turer brukeren starter selv fullføres oftest (67 %); turer som dukker opp etter en forsinkelse fullføres av 31 %.        | Chameleon, 550 mill. datapunkter  | Velkomstkortet _spør_ («Vis meg rundt» / «Ikke nå»). Selve turen starter aldri av seg selv.                                                                                                                                                    |
| 3–4 steg fullføres av 72–74 %, 7 eller flere av 16 %.                                                                    | Chameleon                         | 5 steg per rolle (6 for deltakere med flere kurs).                                                                                                                                                                                             |
| Push-turer avbryter og huskes dårlig; hjelp må være lett å avvise og lett å finne igjen. Ikke forklar det åpenbare.      | Nielsen Norman Group              | «Hopp over», ✕ og Esc på hvert steg. Siste steg viser hvor «Rundtur» ligger. Bare menypunkter som ikke forklarer seg selv er med.                                                                                                              |
| Pek på den ekte funksjonen, ikke et bilde av den.                                                                        | NN/g, Chrome-guiden for app-turer | Hvert steg framhever det ekte menypunktet. Mangler punktet (f.eks. kursvalget for den som har ett kurs), hoppes steget over.                                                                                                                   |
| Dialogsemantikk, fokus inn i dialogen og tilbake etterpå, en overskrift per steg, bruk ved 200 % tekst og 320 px bredde. | developer.chrome.com, WCAG 2.2    | `<dialog>` med `showModal()`, `aria-labelledby`/`aria-describedby`, fokus på hovedknappen, fokus til «Rundtur» når turen er ferdig. Under 768 px ligger kortet som et ark nederst. Piltaster blar. `prefers-reduced-motion` slår av animasjon. |
| Ikke mas.                                                                                                                | NN/g                              | Avslått eller fullført huskes per rolle og bruker; tilbudet kommer ikke igjen før `GUIDE_VERSION` økes.                                                                                                                                        |

## Sidetips for deltakere

Rundturen holdes kort med vilje. For deltakerne, som er viktigst, kommer i
tillegg et kort tips øverst på hver side første gang de åpner den
(Studieplan, Studieløpet, Pensum, Samlinger, Praksis, Innleveringer,
Meldinger, Tavle og Mine diplomer). Tipset sier hva man _gjør_ på siden, og
lukkes med «Skjønner». Dette er kontekstuell hjelp der brukeren faktisk er,
slik NN/g anbefaler i stedet for lange turer.

Kode: `src/components/guide/PageTip.tsx`, tekster i
`src/features/guide/page-tips.ts`. Husket per bruker og side i nettleseren,
og av i testmodus som rundturen.

## Valg å kjenne til

- **Lagres i nettleseren (localStorage)**, ikke i databasen. Den som logger
  inn på en ny maskin får tilbudet én gang til. Det kan flyttes til
  `auth.users.user_metadata` senere uten migrasjon.
- **Av i automatiske tester** (`E2E_TEST_MODE`), så tilbudet ikke legger seg
  over sidene. `tests/e2e/velkomstguide.spec.ts` åpner rundturen fra knappen.
- **Redaktør** får ingen rundtur; menyen deres mangler punktene den viser.
- Nytt innhold i menyen: legg til et steg i `steps.ts` med `target` lik
  menyetiketten (`data-guide` settes fra etiketten i skallene).

## Kilder

- Chameleon, «What 550M data points say about your product tour»: https://www.chameleon.io/blog/mastering-product-tours
- Nielsen Norman Group, «Examples of Tutorials in Apps»: https://www.nngroup.com/articles/onboarding-tutorials/
- Chrome for Developers, «Creating persistent app tours»: https://developer.chrome.com/docs/modern-web-guidance/guides/ui-components/persistent-app-tours
