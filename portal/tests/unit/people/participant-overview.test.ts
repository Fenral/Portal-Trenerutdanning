import { describe, expect, it } from "vitest";

import {
  filterParticipants,
  groupParticipants,
  parseParticipantFilters,
  participantFilterOptions,
  participantFilterQuery,
  summarizeParticipants,
  type ParticipantEntry,
} from "@/features/people/participant-overview";

let counter = 0;
function entry(overrides: Partial<ParticipantEntry>): ParticipantEntry {
  counter += 1;
  return {
    enrollmentId: `e${counter}`,
    profileId: `p${counter}`,
    name: `Deltaker ${counter}`,
    club: "Fana GK",
    county: "Vestland",
    region: "Vestlandet",
    level: "T1",
    year: 2026,
    courseRunId: "c1",
    courseLabel: "Fana",
    state: "not_completed",
    progress: 40,
    ...overrides,
  };
}

const entries = [
  entry({ state: "completed" }),
  entry({ state: "completed", level: "T2" }),
  entry({}),
  entry({ club: "Oslo GK", county: "Oslo", region: "Østlandet" }),
  entry({
    club: "Oslo GK",
    county: "Oslo",
    region: "Østlandet",
    state: "completed",
    year: 2025,
  }),
  entry({ state: "withdrawn" }),
  entry({ club: "", county: null, region: null }),
];

const parse = (query: string) =>
  parseParticipantFilters(new URLSearchParams(query));

describe("participant-overview", () => {
  it("kombinerer filtrene", () => {
    const result = filterParticipants(
      entries,
      parse("niva=T1&omrade=Vestlandet&status=fullfort&ar=2026"),
    );
    expect(result).toHaveLength(1);
    expect(result[0].state).toBe("completed");
    expect(
      filterParticipants(entries, parse("klubb=Oslo+GK&status=fullfort")),
    ).toHaveLength(1);
    expect(filterParticipants(entries, parse("omrade=Oslo"))).toHaveLength(2);
  });

  it("utelater trukne uten statusvalg, og viser dem når de velges", () => {
    expect(filterParticipants(entries, parse(""))).toHaveLength(6);
    expect(filterParticipants(entries, parse("status=trukket"))).toHaveLength(
      1,
    );
  });

  it("filtrerer på ukjent område og uten klubb", () => {
    expect(
      filterParticipants(entries, parse("omrade=Ukjent+område")),
    ).toHaveLength(1);
    expect(filterParticipants(entries, parse("klubb=Uten+klubb"))).toHaveLength(
      1,
    );
  });

  it("regner andel fullført uten trukne", () => {
    const summary = summarizeParticipants(entries);
    expect(summary).toMatchObject({
      total: 7,
      completed: 3,
      notCompleted: 3,
      withdrawn: 1,
      completionRate: 50,
    });
  });

  it("grupperer på landsdel i fast rekkefølge med ukjent sist", () => {
    const groups = groupParticipants(
      filterParticipants(entries, parse("")),
      "omrade",
    );
    expect(groups.map((group) => [group.key, group.total])).toEqual([
      ["Østlandet", 2],
      ["Vestlandet", 3],
      ["Ukjent område", 1],
    ]);
  });

  it("ignorerer ugyldige verdier og bygger lenker tilbake", () => {
    const filters = parse("niva=T9&status=x&ar=abc&fordel=klubb&omrade=Agder");
    expect(filters).toMatchObject({
      level: "",
      status: "",
      year: null,
      groupBy: "klubb",
      area: "Agder",
    });
    expect(participantFilterQuery(filters, { groupBy: "omrade" })).toBe(
      "omrade=Agder",
    );
  });

  it("lager valg bare for det som finnes", () => {
    const options = participantFilterOptions(entries);
    expect(options.years).toEqual([2026, 2025]);
    expect(options.regions.map((group) => group.region)).toEqual([
      "Østlandet",
      "Vestlandet",
    ]);
    expect(options.hasUnknownArea).toBe(true);
    expect(options.clubs).toContain("Uten klubb");
  });
});
