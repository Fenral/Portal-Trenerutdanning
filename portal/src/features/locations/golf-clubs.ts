/**
 * Omtrentlig plassering (golfbanen) for norske golfklubber, brukt til å
 * regne reisevei fra deltakerens klubb til kursstedet.
 *
 * Kilde: Wikipedia, «Liste over golfbaner i Norge» (CC BY-SA 4.0), hentet
 * 19.12.2026, og OpenStreetMap/Nominatim (ODbL) for kursstedene. Ved flere
 * baner per klubb er hovedbanen brukt. Mangler en klubb, vises deltakerne som
 * «ukjent klubb» på kartsiden; legg den til her.
 */
export type GolfClubPoint = Readonly<{
  name: string;
  lat: number;
  lng: number;
}>;

const CLUBS: readonly (readonly [string, number, number])[] = [
  ["Hammerfest og Kvalsund GK", 70.445, 24.3289],
  ["Varanger GK", 70.1101, 29.3734],
  ["Alta GK", 69.9225, 23.0912],
  ["Høken Golf", 69.2772, 15.969],
  ["Karasjok GK", 69.4642, 25.5173],
  ["Harstad GK", 68.8318, 16.4869],
  ["Hinnøy GK", 68.6774, 16.5146],
  ["Ibestad GK", 68.8249, 17.2049],
  ["Bodø GK", 67.277, 14.7334],
  ["Salten GK", 67.3448, 14.5395],
  ["Brønnøysund GK", 65.5479, 12.2738],
  ["Helgeland GK", 65.9267, 13.3087],
  ["Byneset GK", 63.3542, 10.1438],
  ["Austrått GK", 63.7011, 9.7364],
  ["Frosta GK", 63.5833, 10.803],
  ["Hitra Frøya GK", 63.5111, 9.0193],
  ["Trondheim GK", 63.4224, 10.3348],
  ["Klæbu GK", 63.3261, 10.4821],
  ["Kristiansund og Omegn GK", 63.1103, 7.8528],
  ["Giske GK", 62.5346, 6.1264],
  ["Bjorli GK", 62.2444, 8.212],
  ["Florø GK", 61.6099, 5.1304],
  ["Hafjell Golf", 61.2445, 10.4536],
  ["Bjørnefjorden GK", 60.1911, 5.4845],
  ["Elverum GK", 60.8747, 11.6691],
  ["Hemsedal GK", 60.9233, 8.4296],
  ["Atlungstad GK", 60.759, 11.0807],
  ["Gjøvik og Toten GK", 60.6979, 10.7357],
  ["Geilo GK", 60.5247, 8.1965],
  ["Bergen GK", 60.4489, 5.3202],
  ["Fana GK", 60.2905, 5.3118],
  ["Gjerdrum GK", 60.073, 11.0419],
  ["Gran GK", 60.3665, 10.5562],
  ["Hakadal GK", 60.1247, 10.8353],
  ["Hardanger GK", 60.3758, 6.1803],
  ["Tyrifjord GK", 60.0528, 10.2706],
  ["Hauger GK", 60.0022, 10.9843],
  ["Hvam GK", 60.1057, 11.3829],
  ["Herdla GK", 60.5638, 4.9537],
  ["Kongsvinger GK", 60.1207, 12.0521],
  ["Fet GK", 59.9165, 11.1776],
  ["Romerike GK", 59.9358, 11.4367],
  ["Ballerud GK", 59.9084, 10.5794],
  ["Asker GK", 59.8307, 10.3886],
  ["Askim GK", 59.5951, 11.1718],
  ["Borre GK", 59.402, 10.462],
  ["Borregaard GK", 59.2953, 11.1334],
  ["Drammen GK", 59.6668, 10.2232],
  ["Drøbak GK", 59.6752, 10.6492],
  ["Bærum GK", 59.9581, 10.4962],
  ["Eidskog GK", 59.9673, 12.2206],
  ["Eiker GK", 59.736, 10.0128],
  ["Ekholtbruket GK", 59.4047, 10.6891],
  ["Gamle Fredrikstad GK", 59.2041, 10.961],
  ["Garder GK", 59.5686, 10.7821],
  ["Gjersjøen GK", 59.7686, 10.7805],
  ["Grenland og Omegn GK", 59.2686, 9.5704],
  ["Grini GK", 59.9506, 10.6252],
  ["Groruddalen GK", 59.9681, 10.9144],
  ["Grønmo GK", 59.8436, 10.8598],
  ["Haga GK", 59.9441, 10.58],
  ["Halden GK", 59.1191, 11.4094],
  ["Haugaland GK", 59.55, 5.3654],
  ["Haugesund GK", 59.3924, 5.3526],
  ["Hof GK", 59.5384, 10.088],
  ["Holtsmark GK", 59.8726, 10.2654],
  ["Hovden GK", 59.4936, 7.3981],
  ["Kjekstad GK", 59.7562, 10.3777],
  ["Huseby og Hankø GK", 59.2669, 10.7907],
  ["Husøy GK", 59.2393, 10.4671],
  ["Hvaler GK", 59.0513, 11.0238],
  ["Grimstad GK", 58.3564, 8.6292],
  ["Dalane GK", 58.3386, 6.2978],
  ["Bamble GK", 58.9518, 9.5953],
  ["Arendal og Omegn GK", 58.6251, 8.8552],
  ["Bjaavann GK", 58.2389, 8.0544],
  ["Egersund GK", 58.4892, 5.9152],
  ["Gumøy Golf", 58.8924, 9.5226],
  ["Jæren GK", 58.7032, 5.6942],
  ["Karmøy GK", 59.1536, 5.2492],
  ["Kongsberg GK", 59.6156, 9.716],
  ["Krokhol GK", 59.8023, 10.9262],
  ["Kragerø GK", 58.8472, 9.3972],
  ["Kristiansand GK", 58.1437, 8.081],
  ["Utsikten GK", 58.309, 6.9941],
  ["Kvinnherad GK", 59.8617, 5.7653],
  ["Kvitfjell Golf", 61.4729, 10.1693],
  ["Land GK", 60.64, 10.3715],
  ["Larvik GK", 59.0327, 10.0137],
  ["Lillehammer GK", 61.1271, 10.4716],
  ["Lillestrøm GK", 59.9554, 11.074],
  ["Lofoten GK", 68.3413, 14.1372],
  ["Lommedalen GK", 59.9658, 10.4694],
  ["Losby GK", 59.8869, 10.9836],
  ["Lærdal GK", 61.0438, 7.6263],
  ["Mandal GK", 58.0368, 7.4214],
  ["Meland GK", 60.5422, 5.0856],
  ["Midt-Troms GK", 68.9888, 18.5182],
  ["Miklagard GK", 60.0734, 11.1743],
  ["Mjøsen GK", 60.9515, 10.6937],
  ["Ålesund GK", 62.4875, 6.7303],
  ["Modum GK", 59.9683, 10.0139],
  ["Molde GK", 62.7538, 7.2573],
  ["Moss og Rygge GK", 59.3681, 10.6836],
  ["Mørk GK", 59.5292, 11.0014],
  ["Namdal GK", 64.4886, 11.9946],
  ["Namsos GK", 64.4292, 11.4914],
  ["Narvik GK", 68.2409, 17.4157],
  ["Nes GK", 60.1617, 11.427],
  ["Nesbyen GK", 60.534, 9.0248],
  ["Nordfjord GK", 61.9103, 6.012],
  ["Nordhaug GK", 59.9374, 10.571],
  ["Nordvegen GK", 59.3969, 5.247],
  ["Norefjell GK", 60.1869, 9.6074],
  ["Norsjø GK", 59.3033, 9.2635],
  ["North Cape GK", 70.0695, 24.9887],
  ["Nærøysund GK", 64.8564, 11.2911],
  ["Nøtterøy GK", 59.2264, 10.4002],
  ["Odda GK", 60.092, 6.5307],
  ["Ogna GK", 58.5232, 5.7954],
  ["Onsøy GK", 59.2742, 10.791],
  ["Oppdal GK", 62.5956, 9.7098],
  ["Oppegård GK", 59.7718, 10.8134],
  ["Oslo GK", 59.9617, 10.6398],
  ["Oustøen Country Club", 59.8689, 10.5841],
  ["Rana GK", 66.3145, 13.9794],
  ["Preikestolen GK", 58.9929, 6.1017],
  ["Randaberg GK", 59.0265, 5.5894],
  ["Randsfjorden GK", 60.6454, 10.3665],
  ["Rauma GK", 62.5506, 7.6921],
  ["Tønsberg GK", 59.3376, 10.3012],
  ["Ringerike GK", 60.3491, 10.1033],
  ["Rjukan GK", 59.9283, 8.763],
  ["Rygge Flystasjon Golf Club", 59.3865, 10.773],
  ["Røros GK", 62.5912, 11.3619],
  ["Sandane GK", 61.7615, 6.2396],
  ["Sande GK", 59.6025, 10.228],
  ["Sandefjord GK", 59.1104, 10.1815],
  ["Sandnes GK", 58.8703, 5.6879],
  ["Sauda GK", 59.6475, 6.3197],
  ["Selbu GK", 63.1914, 11.0966],
  ["Selje GK", 62.04, 5.3662],
  ["Sirdal GK", 58.9406, 6.9166],
  ["Setesdal GK", 58.5671, 7.7848],
  ["Skei GK", 61.3369, 10.0901],
  ["Ski GK", 59.7197, 10.9191],
  ["Skjeberg GK", 59.2763, 11.1979],
  ["Smøla GK", 63.4239, 7.8581],
  ["Sola GK", 58.8916, 5.6959],
  ["Solum GK", 59.4667, 10.3159],
  ["Soon GK", 59.5323, 10.6801],
  ["Sorknes GK", 61.1702, 11.3376],
  ["Sotra GK", 60.353, 5.0876],
  ["Stavanger GK", 58.958, 5.6625],
  ["Steinkjer GK", 64.0197, 11.5297],
  ["Stiklestad GK", 63.8176, 11.4289],
  ["Stjørdal GK", 63.4874, 10.9313],
  ["Stord GK", 59.8079, 5.5156],
  ["Stranda GK", 62.2282, 6.9023],
  ["Stryn GK", 61.9115, 6.7699],
  ["Sunndal GK", 62.6652, 8.5391],
  ["Sunnfjord GK", 61.488, 6.0806],
  ["Sunnmøre GK", 62.3594, 6.0751],
  ["Surnadal GK", 62.8963, 8.5636],
  ["Tingvoll GK", 63.0097, 7.9987],
  ["Tjøme GK", 59.1113, 10.3929],
  ["Tromsø GK", 69.6526, 19.5933],
  ["Trysil GK", 61.3044, 12.2451],
  ["Tysnes Golf", 60.0162, 5.5497],
  ["Ullensaker GK", 60.1535, 11.1019],
  ["Valdres GK", 60.9269, 9.339],
  ["Vanylven GK", 62.1147, 5.6716],
  ["Vesterålen GK", 68.6636, 15.4771],
  ["Volda GK", 62.1408, 6.1323],
  ["Vildmarken GK", 60.2858, 5.5506],
  ["Voss GK", 60.6795, 6.485],
  ["Vestfold GK", 59.2426, 10.3561],
  ["Veierland GK", 59.1646, 10.3519],
  ["Vrådal GK", 59.3103, 8.4429],
  ["Østmarka GK", 59.7245, 11.0419],
  ["Øya Golfpark", 59.3035, 11.1513],
];

/** Ekstra skrivemåter som brukes i påmeldingslister. Nøkkel og verdi er normaliserte. */
const ALIASES: Readonly<Record<string, string>> = {
  aalesunds: "ålesund",
  aalesund: "ålesund",
  ålesunds: "ålesund",
  "rana golf": "rana",
  "mo i rana": "rana",
  "lillehammer golf park": "lillehammer",
  "randsfjorden golfpark": "randsfjorden",
  øya: "øya golfpark",
  høken: "høken golf",
};

/**
 * «Kristiansund og Omegn Golfklubb», «Kristiansund og omegn GK» og
 * «kristiansund og omegn golfklubb» blir samme nøkkel.
 */
export function normalizeClubName(name: string): string {
  const base = name
    .toLocaleLowerCase("nb-NO")
    .replace(/\(.*?\)/g, " ")
    .replace(/[.,]/g, " ")
    .replace(/\s*&\s*/g, " og ")
    .replace(/\b(golfklubb|golf ?club|gk|golfklubben)\b/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return ALIASES[base] ?? base;
}

const INDEX: ReadonlyMap<string, GolfClubPoint> = new Map(
  CLUBS.map(([name, lat, lng]) => [
    normalizeClubName(name),
    { name, lat, lng },
  ]),
);

export function findGolfClub(
  name: string | null | undefined,
): GolfClubPoint | null {
  if (!name || !name.trim()) return null;
  return INDEX.get(normalizeClubName(name)) ?? null;
}

export const GOLF_CLUB_COUNT = CLUBS.length;

/** Navnene i klubblisten, slik de står der. */
export const GOLF_CLUB_NAMES: readonly string[] = CLUBS.map(([name]) => name);
