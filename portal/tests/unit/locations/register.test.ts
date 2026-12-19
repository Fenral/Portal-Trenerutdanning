import { describe, expect, it } from "vitest";

import {
  buildLocationRegister,
  findRegisteredLocation,
} from "@/features/locations/register";

describe("buildLocationRegister", () => {
  it("slår sammen samme sted og foretrekker raden med adresse", () => {
    const register = buildLocationRegister([
      { location_name: "Oslo GK", start_year: 2027, level: "T1" },
      {
        location_name: "oslo gk ",
        location_address: "Bogstadveien 1",
        location_lat: 59.9,
        location_lng: 10.7,
        start_year: 2025,
        level: "T2",
      },
      { location_name: "Fana GK", start_year: 2026, level: "T1" },
      { location_name: null, start_year: 2026, level: "T3" },
    ]);

    expect(register.map((place) => place.name)).toEqual(["Fana GK", "oslo gk"]);
    expect(register[1]).toMatchObject({
      address: "Bogstadveien 1",
      lat: 59.9,
      levels: ["T1", "T2"],
    });
    expect(findRegisteredLocation(register, "OSLO GK")?.address).toBe(
      "Bogstadveien 1",
    );
    expect(findRegisteredLocation(register, "")).toBeNull();
  });
});
