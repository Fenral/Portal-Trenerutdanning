import { describe, expect, it } from "vitest";

import {
  areaForClub,
  clubsWithoutCounty,
} from "@/features/locations/club-regions";
import { GOLF_CLUB_NAMES } from "@/features/locations/golf-clubs";

describe("club-regions", () => {
  it("gir alle klubbene i klubblisten et fylke", () => {
    expect(clubsWithoutCounty(GOLF_CLUB_NAMES)).toEqual([]);
  });

  it("finner fylke og landsdel også for andre skrivemåter", () => {
    expect(areaForClub("Fana Golfklubb")).toEqual({
      club: "Fana GK",
      county: "Vestland",
      region: "Vestlandet",
    });
    expect(areaForClub("Aalesunds GK")).toMatchObject({
      county: "Møre og Romsdal",
      region: "Midt-Norge",
    });
  });

  it("lar ukjente klubber stå uten område", () => {
    expect(areaForClub(" Ny Golfklubb ")).toEqual({
      club: "Ny Golfklubb",
      county: null,
      region: null,
    });
    expect(areaForClub(null)).toEqual({ club: "", county: null, region: null });
  });
});
