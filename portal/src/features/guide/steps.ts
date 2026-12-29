/**
 * Velkomstguiden: innholdet per rolle.
 *
 * Bygget etter det forskningen sier virker (se docs/velkomstguide.md):
 * - Brukeren velger selv å starte rundturen. Turer brukeren starter selv
 *   fullføres langt oftere enn turer som dukker opp av seg selv.
 * - Kort: 3–5 steg fullføres av rundt tre av fire, 7+ steg av én av seks.
 * - Hvert steg peker på det ekte menypunktet, ikke på et bilde av det.
 * - Siste steg viser hvor rundturen kan åpnes igjen.
 *
 * `target` er verdien i `data-guide` på elementet steget peker på. Et steg
 * hvis mål ikke finnes på skjermen (f.eks. kursvalget når deltakeren bare
 * har ett kurs) hoppes over.
 */

export type GuideRole = "student" | "teacher" | "admin";

export type GuideStep = Readonly<{
  target: string;
  title: string;
  body: string;
}>;

export type GuideContent = Readonly<{
  welcomeTitle: string;
  welcomeBody: string;
  steps: readonly GuideStep[];
}>;

/** Felles siste steg: hvor guiden finnes igjen, og hvem man spør. */
function helpStep(whoToAsk: string): GuideStep {
  return {
    target: "rundtur",
    title: "Rundturen ligger her",
    body: `Trykk på spørsmålstegnet øverst når du vil se dette igjen. ${whoToAsk}`,
  };
}

export const GUIDE_CONTENT: Readonly<Record<GuideRole, GuideContent>> = {
  student: {
    welcomeTitle: "Velkommen til trenerutdanningen",
    welcomeBody:
      "Her finner du pensum, samlinger, praksis og innleveringer for kurset ditt. Vil du ha en rask rundtur? Den tar under ett minutt.",
    steps: [
      {
        target: "kursvalg",
        title: "Velg kurs",
        body: "Går du på flere kurs, bytter du mellom dem her. Resten av menyen gjelder kurset som er valgt.",
      },
      {
        target: "Hjem",
        title: "Start på Hjem",
        body: "Hjem viser de neste fristene øverst, og hvor langt du har kommet. Læringsløp viser alle krav, og Tidslinje viser frister og samlinger i rekkefølge.",
      },
      {
        target: "Læringsløp",
        title: "Alt du må gjøre, på én side",
        body: "Læringsløp viser neste steg og alle kravene, også pensum. Hver modul åpner pensumsiden i en ny fane. Når du har svart riktig på kontrollspørsmålene, får modulen hake.",
      },
      {
        target: "Samlinger",
        title: "Samlinger",
        body: "Program, sted, presentasjon og filer for hver samling. Oppmøtet ditt føres av kurslæreren.",
      },
      {
        target: "Eksamen",
        title: "Lever eksamen",
        body: "Last opp eksamenene og les tilbakemeldingen. Blir noe underkjent, får du en ny frist. Praksistimene fører du under Praksis.",
      },
      helpStep("Står du fast, skriv til kurslæreren din under Meldinger."),
    ],
  },
  teacher: {
    welcomeTitle: "Velkommen som kurslærer",
    welcomeBody:
      "Her følger du deltakerne på kursene dine: oppmøte, godkjenning og beskjeder. Vil du ha en rask rundtur? Den tar under ett minutt.",
    steps: [
      {
        target: "Hjem",
        title: "Det som venter på deg",
        body: "Hjem samler uleste meldinger og samlinger der oppmøtet mangler. Menyen er den samme som deltakerne har.",
      },
      {
        target: "Samlinger",
        title: "Før oppmøte",
        body: "Under Samlinger, fanen Oppmøte, fører du fravær per samling. Oversikten viser hvem som er under kravet om 80 % oppmøte.",
      },
      {
        target: "Deltakere",
        title: "Følg hver deltaker",
        body: "Trykk på en deltaker for å se oppmøte, pensum, praksis og eksamen, hva som mangler og fristen som gjelder.",
      },
      {
        target: "Meldinger",
        title: "Beskjeder og spørsmål",
        body: "Spørsmål fra deltakerne kommer i Meldinger. Beskjeder til hele kurset skriver du på tavla. De sendes også på e-post.",
      },
      helpStep("Har du spørsmål om portalen, kontakt utdanningsansvarlig."),
    ],
  },
  admin: {
    welcomeTitle: "Velkommen til administrasjonen",
    welcomeBody:
      "Her setter du opp kurs, gir folk tilgang og henter ut rapporter. Vil du ha en rask rundtur? Den tar under ett minutt.",
    steps: [
      {
        target: "Oversikt",
        title: "Oversikten",
        body: "Driftsoversikten viser aktive kurs, antall deltakere og det som krever handling nå.",
      },
      {
        target: "Kurs",
        title: "Opprett og følg kurs",
        body: "Opprett et kurs, så kopieres læringsløpet fra forrige kurs på samme nivå med nye frister. Her legger du også til kurslærere.",
      },
      {
        target: "Brukere",
        title: "Gi tilgang",
        body: "Legg til deltakere, kurslærere og administratorer, og gi dem innlogging. Har du en påmeldingsliste, bruk Import.",
      },
      {
        target: "Rapporter",
        title: "Rapporter",
        body: "Oppmøte og framdrift per kurs eller totalt, klare for Excel og årsrapportering.",
      },
      helpStep(
        "Hver rolle har sin egen rundtur, så kurslærere og deltakere får sin første gang de logger inn.",
      ),
    ],
  },
};

/** Hjelp og ordliste per rolle. Lenket fra sidemenyen og «Mer» på mobil. */
export const HELP_PATH: Readonly<Record<GuideRole, string>> = {
  student: "/student/hjelp",
  teacher: "/teacher/hjelp",
  admin: "/admin/hjelp",
};

/** Hendelse på `window` som starter rundturen, f.eks. fra hjelpesiden. */
export const GUIDE_START_EVENT = "trenerportal:start-rundtur";

/** Øk versjonen når innholdet endres så mye at alle bør få tilbud på nytt. */
export const GUIDE_VERSION = 1;

/**
 * Nøkkelen i localStorage. Per rolle og bruker, slik at den som bytter rolle
 * (demo) eller deler maskin får sitt eget førstegangstilbud.
 */
export function guideStorageKey(role: GuideRole, userKey: string): string {
  return `trenerportal:velkomstguide:v${GUIDE_VERSION}:${role}:${userKey}`;
}
