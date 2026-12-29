/**
 * Sidetips for deltakere: en kort forklaring øverst på en side første gang
 * deltakeren åpner den. Utfyller rundturen, som holdes kort med vilje.
 *
 * Kontekstuell hjelp («pull») der brukeren faktisk er, i stedet for en lang
 * tur som må huskes (Nielsen Norman Group). Tipset sier hva man GJØR på
 * siden; sidens egen ingress sier hva den er.
 */

export type PageTip = Readonly<{
  /** Stien (uten ?kurs=) tipset gjelder for, inkludert undersider. */
  path: string;
  title: string;
  body: string;
}>;

export const STUDENT_PAGE_TIPS: readonly PageTip[] = [
  {
    path: "/student/studieplan",
    title: "Alt du må gjøre, på én side",
    body: "«Neste steg» tar deg videre. Trykk på et krav for å se hva som gjenstår. Pensum åpnes i en ny fane. Kom tilbake hit og svar på kontrollspørsmålene, så blir modulen fullført.",
  },
  {
    path: "/student/studielop",
    title: "Hele kurset på én linje",
    body: "«Du er her» viser hvor du er i kurset i dag. Trykk på en samling, frist eller innlevering for å gå rett dit.",
  },
  {
    path: "/student/sessions",
    title: "Før hver samling",
    body: "Se tid, sted og program, og åpne presentasjonen og filene. Oppmøtet føres av kurslæreren, og du trenger minst 80 % for å bli godkjent.",
  },
  {
    path: "/student/practice",
    title: "Slik fører du praksis",
    body: "Trykk «Før en økt» etter hver økt du holder i klubben. Planlegging og evaluering kan utgjøre inntil 20 % av timene. Når alt er ferdig, sender du praksisen til mentoren, som må godkjenne den.",
  },
  {
    path: "/student/assignments",
    title: "Slik leverer du",
    body: "Åpne eksamenen og last opp før fristen. Her ser du om den er bestått. Er den ikke det, får du tilbakemelding og ny frist.",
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
    body: "Når alle kravene i læringsløpet er godkjent, lages diplomet automatisk. Du kan laste det ned så mange ganger du vil.",
  },
];

export function studentPageTipFor(pathname: string): PageTip | undefined {
  return STUDENT_PAGE_TIPS.find(
    (tip) => pathname === tip.path || pathname.startsWith(`${tip.path}/`),
  );
}

export function pageTipStorageKey(userKey: string, path: string): string {
  return `trenerportal:sidetips:v1:${userKey}:${path}`;
}
