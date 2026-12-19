import { findGolfClub } from "./golf-clubs";

/**
 * Fylke (inndelingen fra 2024) for hver golfklubb i golf-clubs.ts, og
 * landsdelen fylket hører til. Brukes til å filtrere og telle deltakere per
 * område. Klubber som ikke står her, havner i «Ukjent område».
 */
export const COUNTIES = [
  "Oslo",
  "Akershus",
  "Østfold",
  "Buskerud",
  "Vestfold",
  "Telemark",
  "Innlandet",
  "Agder",
  "Rogaland",
  "Vestland",
  "Møre og Romsdal",
  "Trøndelag",
  "Nordland",
  "Troms",
  "Finnmark",
] as const;

export type County = (typeof COUNTIES)[number];

export const REGIONS = [
  "Østlandet",
  "Sørlandet",
  "Vestlandet",
  "Midt-Norge",
  "Nord-Norge",
] as const;

export type Region = (typeof REGIONS)[number];

export const UNKNOWN_AREA = "Ukjent område";

const REGION_BY_COUNTY: Readonly<Record<County, Region>> = {
  Oslo: "Østlandet",
  Akershus: "Østlandet",
  Østfold: "Østlandet",
  Buskerud: "Østlandet",
  Vestfold: "Østlandet",
  Telemark: "Østlandet",
  Innlandet: "Østlandet",
  Agder: "Sørlandet",
  Rogaland: "Vestlandet",
  Vestland: "Vestlandet",
  "Møre og Romsdal": "Midt-Norge",
  Trøndelag: "Midt-Norge",
  Nordland: "Nord-Norge",
  Troms: "Nord-Norge",
  Finnmark: "Nord-Norge",
};

const CLUBS_BY_COUNTY: Readonly<Record<County, readonly string[]>> = {
  Oslo: ["Groruddalen GK", "Grønmo GK", "Oslo GK"],
  Akershus: [
    "Asker GK",
    "Ballerud GK",
    "Bærum GK",
    "Drøbak GK",
    "Fet GK",
    "Garder GK",
    "Gjerdrum GK",
    "Gjersjøen GK",
    "Grini GK",
    "Haga GK",
    "Hakadal GK",
    "Hauger GK",
    "Hvam GK",
    "Kjekstad GK",
    "Krokhol GK",
    "Lillestrøm GK",
    "Lommedalen GK",
    "Losby GK",
    "Miklagard GK",
    "Nes GK",
    "Nordhaug GK",
    "Oppegård GK",
    "Oustøen Country Club",
    "Romerike GK",
    "Ski GK",
    "Soon GK",
    "Ullensaker GK",
    "Østmarka GK",
  ],
  Østfold: [
    "Askim GK",
    "Borregaard GK",
    "Ekholtbruket GK",
    "Gamle Fredrikstad GK",
    "Halden GK",
    "Huseby og Hankø GK",
    "Hvaler GK",
    "Moss og Rygge GK",
    "Mørk GK",
    "Onsøy GK",
    "Rygge Flystasjon Golf Club",
    "Skjeberg GK",
    "Øya Golfpark",
  ],
  Buskerud: [
    "Drammen GK",
    "Eiker GK",
    "Geilo GK",
    "Hemsedal GK",
    "Holtsmark GK",
    "Kongsberg GK",
    "Modum GK",
    "Nesbyen GK",
    "Norefjell GK",
    "Ringerike GK",
    "Tyrifjord GK",
  ],
  Vestfold: [
    "Borre GK",
    "Hof GK",
    "Husøy GK",
    "Larvik GK",
    "Nøtterøy GK",
    "Sande GK",
    "Sandefjord GK",
    "Solum GK",
    "Tjøme GK",
    "Tønsberg GK",
    "Veierland GK",
    "Vestfold GK",
  ],
  Telemark: [
    "Bamble GK",
    "Grenland og Omegn GK",
    "Gumøy Golf",
    "Kragerø GK",
    "Norsjø GK",
    "Rjukan GK",
    "Vrådal GK",
  ],
  Innlandet: [
    "Atlungstad GK",
    "Bjorli GK",
    "Eidskog GK",
    "Elverum GK",
    "Gjøvik og Toten GK",
    "Gran GK",
    "Hafjell Golf",
    "Kongsvinger GK",
    "Kvitfjell Golf",
    "Land GK",
    "Lillehammer GK",
    "Mjøsen GK",
    "Randsfjorden GK",
    "Skei GK",
    "Sorknes GK",
    "Trysil GK",
    "Valdres GK",
  ],
  Agder: [
    "Arendal og Omegn GK",
    "Bjaavann GK",
    "Grimstad GK",
    "Hovden GK",
    "Kristiansand GK",
    "Mandal GK",
    "Setesdal GK",
    "Sirdal GK",
    "Utsikten GK",
  ],
  Rogaland: [
    "Dalane GK",
    "Egersund GK",
    "Haugaland GK",
    "Haugesund GK",
    "Jæren GK",
    "Karmøy GK",
    "Nordvegen GK",
    "Ogna GK",
    "Preikestolen GK",
    "Randaberg GK",
    "Sandnes GK",
    "Sauda GK",
    "Sola GK",
    "Stavanger GK",
  ],
  Vestland: [
    "Bergen GK",
    "Bjørnefjorden GK",
    "Fana GK",
    "Florø GK",
    "Hardanger GK",
    "Herdla GK",
    "Kvinnherad GK",
    "Lærdal GK",
    "Meland GK",
    "Nordfjord GK",
    "Odda GK",
    "Sandane GK",
    "Selje GK",
    "Sotra GK",
    "Stord GK",
    "Stryn GK",
    "Sunnfjord GK",
    "Tysnes Golf",
    "Vildmarken GK",
    "Voss GK",
  ],
  "Møre og Romsdal": [
    "Giske GK",
    "Kristiansund og Omegn GK",
    "Molde GK",
    "Rauma GK",
    "Smøla GK",
    "Stranda GK",
    "Sunndal GK",
    "Sunnmøre GK",
    "Surnadal GK",
    "Tingvoll GK",
    "Vanylven GK",
    "Volda GK",
    "Ålesund GK",
  ],
  Trøndelag: [
    "Austrått GK",
    "Byneset GK",
    "Frosta GK",
    "Hitra Frøya GK",
    "Klæbu GK",
    "Namdal GK",
    "Namsos GK",
    "Nærøysund GK",
    "Oppdal GK",
    "Røros GK",
    "Selbu GK",
    "Steinkjer GK",
    "Stiklestad GK",
    "Stjørdal GK",
    "Trondheim GK",
  ],
  Nordland: [
    "Bodø GK",
    "Brønnøysund GK",
    "Helgeland GK",
    "Høken Golf",
    "Lofoten GK",
    "Narvik GK",
    "Rana GK",
    "Salten GK",
    "Vesterålen GK",
  ],
  Troms: [
    "Harstad GK",
    "Hinnøy GK",
    "Ibestad GK",
    "Midt-Troms GK",
    "Tromsø GK",
  ],
  Finnmark: [
    "Alta GK",
    "Hammerfest og Kvalsund GK",
    "Karasjok GK",
    "North Cape GK",
    "Varanger GK",
  ],
};

const COUNTY_BY_CLUB: ReadonlyMap<string, County> = new Map(
  COUNTIES.flatMap((county) =>
    CLUBS_BY_COUNTY[county].map((club) => [club, county] as const),
  ),
);

export type ClubArea = Readonly<{
  /** Klubbnavnet slik det står i klubblisten, ellers slik det ble skrevet. */
  club: string;
  county: County | null;
  region: Region | null;
}>;

export function regionForCounty(county: County): Region {
  return REGION_BY_COUNTY[county];
}

/** Klubb, fylke og landsdel for et klubbnavn fra en profil eller en påmeldingsliste. */
export function areaForClub(name: string | null | undefined): ClubArea {
  const trimmed = name?.trim() ?? "";
  const known = findGolfClub(trimmed);
  const county = known ? (COUNTY_BY_CLUB.get(known.name) ?? null) : null;
  return {
    club: known?.name ?? trimmed,
    county,
    region: county ? REGION_BY_COUNTY[county] : null,
  };
}

/** Klubbene i listen som mangler fylke. Skal være tom; testen passer på det. */
export function clubsWithoutCounty(names: readonly string[]): string[] {
  return names.filter((name) => !COUNTY_BY_CLUB.has(name));
}
