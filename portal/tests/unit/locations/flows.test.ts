import { describe, expect, it } from "vitest";

import { arcPath, buildClubFlows } from "@/features/locations/flows";
import type { CourseLocation } from "@/features/locations/load-location-map";

function course(
  id: string,
  lat: number | null,
  clubs: CourseLocation["clubs"],
): CourseLocation {
  return {
    id,
    level: "T1",
    title: id,
    startYear: 2026,
    locationName: id,
    address: null,
    lat,
    lng: lat === null ? null : 10,
    participantCount: clubs.reduce((sum, club) => sum + club.count, 0),
    clubs,
    unknownClubCount: 0,
  };
}

describe("trenerflyt", () => {
  it("samler hver klubbs deltakere på tvers av kurs", () => {
    const fana = { clubName: "Fana GK", count: 2, lat: 60.29, lng: 5.31 };
    const oslo = { clubName: "Oslo GK", count: 1, lat: 59.96, lng: 10.64 };
    const flows = buildClubFlows([
      course("a", 60, [fana, oslo]),
      course("b", 61, [{ ...fana, count: 3 }]),
      course("uten-sted", null, [oslo]),
    ]);

    expect(flows.map((flow) => [flow.clubName, flow.total])).toEqual([
      ["Fana GK", 5],
      ["Oslo GK", 1],
    ]);
    expect(flows[0]?.destinations).toEqual([
      { courseId: "b", count: 3 },
      { courseId: "a", count: 2 },
    ]);
  });

  it("buen starter i klubben og ender på kursstedet", () => {
    const path = arcPath({ lat: 60, lng: 5 }, { lat: 59, lng: 10 }, 10);
    expect(path).toHaveLength(11);
    expect(path[0]).toEqual([60, 5]);
    expect(path[10]?.[0]).toBeCloseTo(59);
    expect(path[10]?.[1]).toBeCloseTo(10);
  });
});
