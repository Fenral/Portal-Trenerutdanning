/**
 * Hjelpesidene: korte forklaringer og ordliste per rolle.
 *
 * Teksten skal stemme med koden. Tallene her er hentet fra:
 *  - 80 % oppmøte: oppmøtekravet i læringsløpet og oppmøtematrisen.
 *  - 20 % planlegging: practice_requirements.max_planning_percent (standard 20).
 *  - Praksistimer: practice_definitions.required_minutes (45 t på Trener 1,
 *    75 t på Trener 2). Læringsløpet viser tallet for kurset deltakeren går på.
 *  - Personlig lenke: LOGIN_LINK_DAYS i admin-accounts.ts.
 * Endres reglene, endres teksten her.
 */

import { LOGIN_LINK_DAYS } from "@/features/access/accounts/admin-accounts";

import type { GuideRole } from "./steps";

export type HelpEntry = Readonly<{
  /** Begrepet slik det står i portalen. Uten begrep blir teksten et avsnitt. */
  term?: string;
  text: string;
}>;

export type HelpSection = Readonly<{
  /** Anker i adressen, f.eks. /student/hjelp#praksis. */
  id: string;
  title: string;
  entries: readonly HelpEntry[];
}>;

export type HelpContent = Readonly<{
  title: string;
  lead: string;
  /** Sidene teksten nevner. Navnet blir lenke der det står. */
  pages: Readonly<Record<string, string>>;
  sections: readonly HelpSection[];
}>;

const ATTENDANCE_PERCENT = 80;
const PLANNING_PERCENT = 20;

/** Felles ordliste for kurslærer og admin: det deltakerne ser. */
const sharedGlossary: HelpSection = {
  id: "ordliste",
  title: "Ordliste",
  entries: [
    {
      term: "Læringsløp",
      text: "Alt deltakeren må fullføre: oppmøte, pensum, praksis og, på Trener 2 og 3, eksamen. Siden er deltakerens sjekkliste, med lenke til der hvert krav gjøres.",
    },
    {
      term: "Tidslinje",
      text: "Hele kurset i tidsrekkefølge, med samlinger, frister, praksis og prøver. Merket «I dag» viser hvor deltakeren er nå.",
    },
    {
      term: "Pensum",
      text: "Innholdet deltakeren skal lese, tema for tema. Selve pensumet ligger utenfor portalen, én lenke per tema. I portalen svarer deltakeren på kontrollspørsmål.",
    },
    {
      term: "Obligatorisk krav",
      text: "Må godkjennes for alle.",
    },
    {
      term: "Valgfritt krav",
      text: "Deltakeren velger selv. «Velg 2» betyr at minst to av de valgfrie må velges og godkjennes.",
    },
    {
      term: `${PLANNING_PERCENT} %-regelen`,
      text: `Inntil ${PLANNING_PERCENT} % av timeminimumet i praksiskravet kan være planlegging og evaluering. Resten må være økter deltakeren leder.`,
    },
    {
      term: "Oppmøtekrav",
      text: `Deltakeren må ha minst ${ATTENDANCE_PERCENT} % oppmøte på samlingene.`,
    },
    {
      term: "Hake",
      text: "Settes automatisk når et krav er oppfylt. Ingen huker av selv.",
    },
    {
      term: "Diplom",
      text: "Lages automatisk som PDF når alle krav i læringsløpet er godkjent.",
    },
    {
      term: "Tavle",
      text: "Beskjeder til alle på ett kurs. Det viktigste vises øverst på deltakernes Hjem.",
    },
    {
      term: "Meldinger",
      text: "Samtaler mellom én deltaker og kurslæreren.",
    },
  ],
};

export const HELP_CONTENT: Readonly<Record<GuideRole, HelpContent>> = {
  student: {
    title: "Hjelp",
    lead: "Kort forklart: hva ordene i portalen betyr, og hva som skal til for å bli godkjent.",
    pages: {
      Hjem: "/student",
      Læringsløp: "/student/studieplan",
      Læringsløpet: "/student/studieplan",
      Tidslinje: "/student/studielop",
      Pensum: "/student/studieplan",
      Praksis: "/student/practice",
      Eksamen: "/student/assignments",
      Oppmøte: "/student/sessions",
      "Mine diplomer": "/student/certificates",
      Diplom: "/student/certificates",
      Tavle: "/student/tavle",
      Meldinger: "/student/messages",
    },
    sections: [
      {
        id: "studieplan",
        title: "Læringsløp og Tidslinje",
        entries: [
          {
            term: "Læringsløp",
            text: "Alt du må fullføre: pensum, praksis, oppmøte og, på Trener 2 og 3, eksamen. Øverst står neste steg. Trykk på et krav for å se hva som gjenstår.",
          },
          {
            term: "Tidslinje",
            text: "Hele kurset i tidsrekkefølge, med samlinger, frister, praksis og prøver. Merket «I dag» viser hvor du er nå.",
          },
          {
            term: "Pensum",
            text: "Innholdet du skal lese, modul for modul. Du finner det i Læringsløp. Hver modul åpner pensumsiden i en ny fane. Kom tilbake og svar på kontrollspørsmålene, så får modulen hake.",
          },
        ],
      },
      {
        id: "krav",
        title: "Obligatoriske og valgfrie krav",
        entries: [
          {
            term: "Obligatorisk",
            text: "Alle obligatoriske krav må godkjennes.",
          },
          {
            term: "Valgfritt",
            text: "Du velger selv hvilke du tar. «Velg 2» betyr at du velger minst to av dem. Du kan bytte så lenge kravet ikke er merket som ferdig.",
          },
        ],
      },
      {
        id: "praksis",
        title: "Praksistimer",
        entries: [
          {
            text: "Før hver økt du holder i klubben under Praksis, med dato, målgruppe, varighet og tema. Alle timer du fører teller mot totalen. Læringsløpet viser hvor mange timer som gjelder for ditt kurs, for eksempel 45 timer på Trener 1 og 75 timer på Trener 2.",
          },
          {
            term: `${PLANNING_PERCENT} %-regelen`,
            text: `Inntil ${PLANNING_PERCENT} % av timeminimumet i praksiskravet kan være planlegging og evaluering. Resten må være økter du leder selv.`,
          },
        ],
      },
      {
        id: "innsending",
        title: "Send praksisen til kontaktpersonen",
        entries: [
          {
            term: "Ferdig på et krav",
            text: "Når du har gjort det kravet ber om, merker du det som ferdig. Da får det hake.",
          },
          {
            term: "Send praksisen",
            text: "Når kravene er ferdige og totalen er nådd, sender du praksisen til kontaktpersonen på e-post. Kontaktpersonen leser den og svarer «Jeg godkjenner» eller «Jeg godkjenner ikke», med en kommentar. Praksisen teller først når kontaktpersonen har godkjent. Loggen er låst så lenge. Svarer ikke kontaktpersonen, tar du kontakt med hen.",
          },
        ],
      },
      {
        id: "frister",
        title: "Frister og ny frist",
        entries: [
          {
            text: "Fristene står under Tidslinje, og det som haster, står på Hjem. Trener 2 og 3 har eksamen; den leverer du under Eksamen.",
          },
          {
            term: "Underkjent",
            text: "Du får alltid en tilbakemelding og en ny frist. Rett opp og lever på nytt innen den nye fristen.",
          },
        ],
      },
      {
        id: "oppmote",
        title: "Oppmøte",
        entries: [
          {
            text: `Du må ha minst ${ATTENDANCE_PERCENT} % oppmøte på samlingene. Kurslæreren fører oppmøtet, og fravær føres i hele timer. Læringsløpet viser hvor du ligger.`,
          },
        ],
      },
      {
        id: "hake",
        title: "Haken",
        entries: [
          {
            text: "Du huker bare av praksiskravene selv. Haken settes automatisk når du har svart riktig på kontrollspørsmålene, når kontaktpersonen har godkjent praksisen, eller når eksamenen er bestått.",
          },
        ],
      },
      {
        id: "diplom",
        title: "Diplom",
        entries: [
          {
            text: "Når alle kravene i læringsløpet er godkjent, lages diplomet automatisk. Det henger på Hjem med en gang, ligger under Mine diplomer, og du kan laste det ned så mange ganger du vil.",
          },
        ],
      },
      {
        id: "tavle",
        title: "Tavle og Meldinger",
        entries: [
          {
            term: "Tavle",
            text: "Beskjeder til hele kurset fra kurslæreren og utdanningsansvarlig. Du finner dem på Hjem.",
          },
          {
            term: "Meldinger",
            text: "Skriv til kurslæreren når du lurer på noe om kurset. Svaret kommer i samme samtale.",
          },
        ],
      },
    ],
  },
  teacher: {
    title: "Hjelp for kurslærere",
    lead: "Kort forklart: arbeidet ditt i portalen, og ordene deltakerne møter.",
    pages: {
      Hjem: "/teacher",
      Læringsløp: "/teacher/studieplan",
      Deltakere: "/teacher/participants",
      Eksamen: "/teacher/eksamen",
      Pensum: "/teacher/course",
      Samlinger: "/teacher/sessions",
      Oppmøte: "/teacher/attendance",
      Oppmøtekrav: "/teacher/attendance",
      Praksis: "/teacher/practice",
      Tavle: "/teacher/tavle",
      Meldinger: "/teacher/inbox",
    },
    sections: [
      {
        id: "koen",
        title: "Krever din handling",
        entries: [
          {
            text: "Hjem i menyen er køen din. Den samler uleste meldinger og samlinger der oppmøtet mangler. Start øverst i køen.",
          },
        ],
      },
      {
        id: "oppmote",
        title: "Føre oppmøte",
        entries: [
          {
            text: `Under Samlinger, fanen Oppmøte, fører du fravær i hele timer per samling. Totalen viser oppmøteprosenten mot kravet om ${ATTENDANCE_PERCENT} %, så du ser hvem som ligger under.`,
          },
        ],
      },
      {
        id: "progresjon",
        title: "Se hvor langt en deltaker er kommet",
        entries: [
          {
            text: "Trykk på navnet under Deltakere. Der står oppmøte, pensum, praksis og eksamen med det som mangler og fristen som gjelder, likt det deltakeren selv ser i Læringsløp.",
          },
          {
            term: "Eksamen",
            text: "Du ser resultatet og det som er levert. Golfforbundet vurderer eksamen og gir nye frister.",
          },
        ],
      },
      {
        id: "vurdering",
        title: "Hvem godkjenner praksisen?",
        entries: [
          {
            text: "Kontaktpersonen i klubben. Deltakeren sender praksisen når den er ferdig, og kontaktpersonen svarer på en egen side uten å logge inn. Golfforbundet kan avgjøre selv når kontaktpersonen ikke svarer.",
          },
          {
            term: "Kontaktperson",
            text: "Kontaktpersonen kommer med påmeldinga. Mangler hen, eller er adressen feil, retter du det i praksisrapporten.",
          },
        ],
      },
      {
        id: "praksisrapport",
        title: "Praksisrapport",
        entries: [
          {
            text: "Under Praksis har hver deltaker en praksisrapport med kontaktperson, økter, timer og krav, og svaret fra kontaktpersonen.",
          },
        ],
      },
      {
        id: "tavle",
        title: "Tavle og Meldinger",
        entries: [
          {
            term: "Tavle",
            text: "Tavla står nederst på Hjem. Det du skriver der, ser alle deltakerne på kurset. Fest det som er viktig, så står det øverst på deres Hjem. Beskjeden sendes også på e-post fra Golfforbundet, med kontaktinfoen din, siden e-posten ikke kan besvares.",
          },
          {
            term: "Meldinger",
            text: "Spørsmål fra deltakerne. Svaret havner i samme samtale.",
          },
        ],
      },
      sharedGlossary,
    ],
  },
  admin: {
    title: "Hjelp for administrasjon",
    lead: "Kort forklart: oppsett av kurs, tilgang og rapporter, og ordene deltakerne møter.",
    pages: {
      Kurs: "/admin/courses",
      Import: "/admin/import",
      Brukere: "/admin/brukere",
      Tilganger: "/admin/access",
      Deltakere: "/admin/deltakere",
      Rapporter: "/admin/reports",
    },
    sections: [
      {
        id: "kurs",
        title: "Opprette kurs",
        entries: [
          {
            text: "Under Kurs oppretter du et nytt kurs. Læringsløpet kopieres fra det nyeste kurset på samme nivå, og du setter nye frister og samlinger. Læringsløpet redigeres ikke i portalen.",
          },
        ],
      },
      {
        id: "eksamen",
        title: "Eksamen og nye frister",
        entries: [
          {
            text: "Åpne kurset under Kurs og velg Eksamen. Der vurderer du besvarelser, registrerer bestått eller ikke bestått og gir nye frister. Kurslæreren ser resultatet, men kan ikke endre det.",
          },
        ],
      },
      {
        id: "import",
        title: "Import av deltakere",
        entries: [
          {
            text: "Last opp originaleksporten (Excel) fra påmeldingssystemet under Import. Du ser rad for rad hva som skjer før noe lagres.",
          },
        ],
      },
      {
        id: "tilganger",
        title: "Brukere og tilganger",
        entries: [
          {
            term: "Brukere",
            text: "Legg til personer, lag innlogging og sperr. Søk på navn, e-post eller klubb, og filtrer på kurs, rolle og innlogging.",
          },
          {
            term: "Tilganger",
            text: "Gi kurslærere tilgang til kurs. Kurs uten kurslærer står øverst, fordi deltakerne der ikke har noen å levere til.",
          },
          {
            term: "Deltakere",
            text: "Fremdrift for deltakere per nivå, område, klubb og år.",
          },
        ],
      },
      {
        id: "innlogging",
        title: "Innlogging med personlig lenke",
        entries: [
          {
            text: `Når du lager innlogging, får personen en personlig lenke. Den virker én gang i ${LOGIN_LINK_DAYS} dager, og personen lager passordet sitt selv. Brukernavnet er alltid e-postadressen.`,
          },
          {
            term: "Ny lenke",
            text: "Lager en ny lenke. Det gamle passordet og eldre lenker slutter å virke.",
          },
          {
            term: "Sperr",
            text: "Personen kan ikke logge inn før du åpner igjen.",
          },
        ],
      },
      {
        id: "rapporter",
        title: "Rapporter og NIF",
        entries: [
          {
            text: "Under Rapporter henter du oppmøte og fremdrift per kurs eller totalt, som Excel og PDF. NIF-årsrapporten lastes ned per kurs.",
          },
        ],
      },
      sharedGlossary,
    ],
  },
};
