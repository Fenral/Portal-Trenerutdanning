/**
 * Kapitlene på pensumsidene i Trenerløypa. Portalen har ikke egne data om dem,
 * så lista er hentet fra delene på hver side (overskrift og anker) 29.12.2026.
 * Endres en pensumside, må raden her endres også. Sider uten kapitler står
 * ikke her og åpnes med «Les».
 */
export type PensumChapter = Readonly<{ anchor: string; title: string }>;

const CHAPTERS: Readonly<
  Record<string, readonly (readonly [anchor: string, title: string])[]>
> = {
  "trener-1/aldersrelatert-1": [
    ["skjelettet", "Skjelettet"],
    ["musklene", "Musklene"],
    ["utholdenhet", "Utholdenhet"],
    ["motorikk", "Motorikk"],
  ],
  "trener-1/ballfluktslovene": [
    ["retning", "Retning"],
    ["hoyde", "Høyde"],
  ],
  "trener-1/impact": [
    ["tannhjul", "Tre tannhjul"],
    ["lifeskills", "Life Skills"],
    ["okta", "Økta"],
    ["bygg", "Bygg øvelsen"],
  ],
  "trener-1/trenerrollen": [
    ["rollen", "Rollen"],
    ["treningshverdag", "Attraktiv treningshverdag"],
    ["konkurranser", "Konkurranser"],
  ],
  "trener-2/d-plane": [
    ["d-plane", "D-plane"],
    ["spin-loft", "Spin loft"],
    ["treffpunkt", "Treffpunkt"],
    ["trackman-tallene", "Trackman-tallene"],
  ],
  "trener-2/idrettsernaering-1": [
    ["viktigst", "Det viktigste først"],
    ["variert", "Nok og variert"],
    ["rytme", "Måltidsrytme og planlegging"],
  ],
  "trener-2/idrettsernaering-2": [
    ["rundt-trening", "Mat rundt trening"],
    ["kosttilskudd", "Kosttilskudd"],
    ["nok-energi", "Nok energi"],
  ],
  "trener-2/juniorgolf": [
    ["trappen", "Utviklingstrappen"],
    ["naa", "Nåsituasjonen"],
    ["til", "Hva som skal til"],
  ],
  "trener-2/ren-utover": [
    ["reglene", "Reglene"],
    ["lista", "Lista og legemidlene"],
    ["kontrollen", "Dopingkontrollen"],
    ["kosttilskudd", "Kosttilskudd"],
    ["helsen", "Helsekonsekvenser"],
    ["treneren", "Treneren"],
  ],
  "trener-2/sunn-idrett": [["vekst", "Vekst og utvikling"]],
  "trener-2/svinggeometri": [
    ["low-point", "Low point"],
    ["svingsenter", "Svingsenter"],
    ["swing-direction", "Swing direction"],
    ["swing-plane", "Swing plane"],
    ["ballposisjon", "Ballposisjon og køllene"],
    ["ballflukten", "Til ballflukten"],
    ["lekeplassen", "Lekeplassen"],
    ["avansert", "Dybde og radius"],
  ],
  "trener-2/trening-av-egenskapene": [
    ["kondisjon", "Kondisjon og utholdenhet"],
    ["styrke", "Muskelstyrke"],
    ["hurtighet", "Hurtighet og spenst"],
  ],
  "trener-2/treningslaere-og-kroppen": [
    ["prinsippene", "Prinsippene"],
    ["prestasjonen", "Prestasjonen"],
    ["kroppen", "Kroppen i arbeid"],
  ],
  "trener-3/belastning": [
    ["skadene", "Skadene"],
    ["belastningen", "Belastningen"],
    ["kontrollen", "Kontrollen"],
  ],
  "trener-3/fra-treff-til-landing": [
    ["treffet", "Treffet"],
    ["spinnet", "Spinnet"],
    ["landingen", "Landingen"],
    ["malingen", "Målingen"],
  ],
  "trener-3/grepet": [
    ["tre-ledd", "Tre ledd per hånd"],
    ["paradokset", "Paradokset"],
    ["samme-blad", "Samme face angle, ulike grep"],
  ],
  "trener-3/leddene-og-bladet": [
    ["ett-ledd", "Ett ledd om gangen"],
    ["korridoren", "Korridoren"],
    ["ytterposisjon", "Ytterposisjon"],
  ],
  "trener-3/lie": [
    ["skraaning", "Skråning"],
    ["underlag", "Underlag"],
    ["beslutninger", "Beslutninger"],
  ],
  "trener-3/statistikk": [
    ["snittet", "Snittet lyver"],
    ["hvor-mange", "Hvor mange slag?"],
    ["flaks", "Flaks eller ferdighet"],
    ["awful", "Awful shots"],
    ["mandag", "Det du gjør mandag"],
  ],
  "trener-3/treffpunkt": [
    ["flaten", "Flaten"],
    ["hoyt-og-lavt", "Høyt og lavt"],
    ["ta-og-hael", "Tå og hæl"],
    ["kolledesign", "Kølledesign"],
    ["arsaker", "Hva flytter treffet"],
  ],
};

const PENSUM_URL =
  /^https:\/\/trenerloypa\.vercel\.app\/(trener-[123])\/pensum\/([a-z0-9-]+)\/?$/;

export function pensumChapters(
  externalUrl: string | null,
): readonly PensumChapter[] {
  const match = externalUrl?.match(PENSUM_URL);
  if (!match) return [];
  return (CHAPTERS[`${match[1]}/${match[2]}`] ?? []).map(([anchor, title]) => ({
    anchor,
    title,
  }));
}

/** Pensumadressen med kapittelet, når kapittelet finnes på siden. */
export function chapterUrl(externalUrl: string, anchor: string | null): string {
  return pensumChapters(externalUrl).some(
    (chapter) => chapter.anchor === anchor,
  )
    ? `${externalUrl}#${anchor}`
    : externalUrl;
}
