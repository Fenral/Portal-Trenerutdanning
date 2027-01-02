import { describe, expect, it } from "vitest";

import {
  findGolfClub,
  normalizeClubName,
} from "@/features/locations/golf-clubs";
import {
  estimateTravel,
  formatDuration,
  haversineKm,
  needsOvernight,
} from "@/features/locations/travel";

describe("golfklubber", () => {
  it("finner klubben uansett skrivemåte", () => {
    expect(findGolfClub("Kristiansund og Omegn Golfklubb")?.name).toBe(
      "Kristiansund og Omegn GK",
    );
    expect(findGolfClub("kristiansund og omegn gk")?.name).toBe(
      "Kristiansund og Omegn GK",
    );
    expect(findGolfClub("Aalesunds GK")?.name).toBe("Ålesund GK");
    expect(findGolfClub("Losby Golfklubb")?.name).toBe("Losby GK");
  });

  it("leser «&» som «og»", () => {
    expect(findGolfClub("Grenland & Omegn Golfklubb")?.name).toBe(
      "Grenland og Omegn GK",
    );
  });

  it("gir null for tom eller ukjent klubb", () => {
    expect(findGolfClub(null)).toBeNull();
    expect(findGolfClub("  ")).toBeNull();
    expect(findGolfClub("Finnes Ikke GK")).toBeNull();
  });

  it("normaliserer bort klubbord og tegnsetting", () => {
    expect(normalizeClubName("Oslo Golfklubb.")).toBe("oslo");
  });
});

describe("reisevei", () => {
  const oslo = { lat: 59.9617, lng: 10.6398 };
  const bergen = { lat: 60.2905, lng: 5.3118 };

  it("regner luftlinje omtrent riktig", () => {
    expect(haversineKm(oslo, bergen)).toBeGreaterThan(290);
    expect(haversineKm(oslo, bergen)).toBeLessThan(310);
  });

  it("anslår vei og tid og gir overnatting over grensen", () => {
    const travel = estimateTravel(oslo, bergen);
    expect(travel.source).toBe("estimate");
    expect(travel.km).toBeGreaterThan(370);
    expect(needsOvernight(travel, 120)).toBe(true);
    expect(needsOvernight({ minutes: 100 }, 120)).toBe(false);
  });

  it("skriver tid på norsk", () => {
    expect(formatDuration(42)).toBe("40 min");
    expect(formatDuration(125)).toBe("2 t 5 min");
    expect(formatDuration(180)).toBe("3 t");
  });
});
