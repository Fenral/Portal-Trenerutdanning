/**
 * Sidetips for deltakere: en kort forklaring øverst på en side første gang
 * deltakeren åpner den. Utfyller rundturen, som holdes kort med vilje.
 *
 * Kontekstuell hjelp («pull») der brukeren faktisk er, i stedet for en lang
 * tur som må huskes (Nielsen Norman Group). Tipset sier hva man GJØR på
 * siden; sidens egen ingress sier hva den er.
 */

export type PageTip = Readonly<{
  /** Stien (uten ?kurs=) tipset gjelder for, inkludert undersider. Slutter
   *  den på «/», gjelder tipset bare undersidene. */
  path: string;
  title: string;
  body: string;
}>;

export const STUDENT_PAGE_TIPS: readonly PageTip[] = [
  {
    path: "/student/studieplan",
    title: "Sjekklisten for å bli godkjent",
    body: "Her står alle kravene: oppmøte, pensum, praksis og eksamener. Hvert krav lenker til siden der du gjør det. Når alt er oppfylt, kommer diplomet av seg selv.",
  },
  {
    path: "/student/studielop",
    title: "Hele kurset på én linje",
    body: "«Du er her» viser hvor du er i kurset i dag. Trykk på en samling, frist eller innlevering for å gå rett dit.",
  },
  {
    // Bare kurssidene under; /student/courses alene er kursoversikten.
    path: "/student/courses/",
    title: "Slik jobber du med pensum",
    body: "Ta temaene i rekkefølge. Hvert steg åpner pensumet i en ny fane. Kom tilbake hit og svar på kontrollspørsmålene, så blir steget fullført. «Fortsett» tar deg til neste steg.",
  },
  {
    path: "/student/content",
    title: "Slik jobber du med pensum",
    body: "Ta temaene i rekkefølge. Hvert steg åpner pensumet i en ny fane. Kom tilbake hit og svar på kontrollspørsmålene, så blir steget fullført.",
  },
  {
    path: "/student/sessions",
    title: "Før hver samling",
    body: "Se tid, sted og program, og last ned filene kurslæreren legger ut. Oppmøtet føres av kurslæreren, og du trenger minst 80 % for å bli godkjent.",
  },
  {
    path: "/student/practice",
    title: "Slik fører du praksis",
    body: "Trykk «Før økt på dette kravet» etter hver økt du holder i klubben. Planlegging og evaluering kan utgjøre inntil 20 % av timene. Kurslæreren ser øktene og godkjenner kravene.",
  },
  {
    path: "/student/assignments",
    title: "Slik leverer du",
    body: "Åpne en innlevering og last opp før fristen. Kurslæreren godkjenner, eller ber deg utbedre. Da får du tilbakemelding og ny frist her.",
  },
  {
    path: "/student/messages",
    title: "Spør kurslæreren",
    body: "Skriv til kurslæreren når du lurer på noe om kurset. Svaret kommer i samme samtale, og nye meldinger vises på Hjem.",
  },
  {
    path: "/student/tavle",
    title: "Beskjeder til hele kurset",
    body: "Her legger kurslæreren og utdanningsansvarlig ut beskjeder. De viktigste står også øverst på Hjem.",
  },
  {
    path: "/student/certificates",
    title: "Diplomet kommer hit",
    body: "Når alle kravene i studieplanen er godkjent, lages diplomet automatisk. Du kan laste det ned så mange ganger du vil.",
  },
];

export function studentPageTipFor(pathname: string): PageTip | undefined {
  return STUDENT_PAGE_TIPS.find((tip) =>
    tip.path.endsWith("/")
      ? pathname.startsWith(tip.path)
      : pathname === tip.path || pathname.startsWith(`${tip.path}/`),
  );
}

export function pageTipStorageKey(userKey: string, path: string): string {
  return `trenerportal:sidetips:v1:${userKey}:${path}`;
}
