import { describe, expect, it } from "vitest";

import { getNextActivity } from "@/features/learning/next-activity";

const activities = [
  { id: "a1", title: "Innlevering 1" },
  { id: "a2", title: "Innlevering 2" },
  { id: "a3", title: "Innlevering 3" },
];

describe("getNextActivity", () => {
  it("velger første åpne aktivitet som ikke er fullført", () => {
    expect(getNextActivity(activities, new Set(["a1"]), [])?.id).toBe("a2");
  });

  it("hopper over aktiviteter som ligger til vurdering hos læreren", () => {
    // Studenten har gjort sin del av a2; å anbefale den igjen er å be om
    // arbeid som ikke kan gjøres.
    expect(
      getNextActivity(activities, new Set(["a1"]), [], new Set(["a2"]))?.id,
    ).toBe("a3");
  });

  it("returnerer null når alt gjenstående ligger til vurdering", () => {
    expect(
      getNextActivity(activities, new Set(["a1"]), [], new Set(["a2", "a3"])),
    ).toBeNull();
  });
});
