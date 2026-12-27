import { describe, expect, it } from "vitest";

import {
  groupModulesByRequirement,
  requirementGroupFor,
} from "@/app/teacher/participants/[enrollmentId]/requirement-groups";

function module(id: string, title: string, completedCount = 0, totalCount = 1) {
  return { id, title, completedCount, totalCount };
}

describe("requirementGroupFor", () => {
  it("plasserer modulene under kravene i studieplanen", () => {
    expect(requirementGroupFor("Kom i gang")).toBe("oppstart");
    expect(requirementGroupFor("Golfteknikk")).toBe("pensum");
    expect(requirementGroupFor("Avslutning")).toBe("pensum");
    expect(requirementGroupFor("Praksis")).toBe("praksis");
    expect(requirementGroupFor("Innlevering")).toBe("eksamen");
    expect(requirementGroupFor("Eksamen")).toBe("eksamen");
  });
});

describe("groupModulesByRequirement", () => {
  it("setter kravene i tidsrekkefølge med eksamen sist og summerer", () => {
    const groups = groupModulesByRequirement([
      module("e", "Eksamen", 1, 3),
      module("p", "Praksis", 0, 1),
      module("t1", "Ballflukt og treff", 2, 3),
      module("k", "Kom i gang", 2, 2),
      module("t2", "Leddene og grepet", 1, 2),
    ]);
    expect(groups.map((group) => group.key)).toEqual([
      "oppstart",
      "pensum",
      "praksis",
      "eksamen",
    ]);
    const pensum = groups[1];
    expect(pensum?.modules.map((m) => m.id)).toEqual(["t1", "t2"]);
    expect([pensum?.completedCount, pensum?.totalCount]).toEqual([3, 5]);
  });

  it("utelater krav uten moduler", () => {
    expect(
      groupModulesByRequirement([module("t", "Golfteknikk")]).map((g) => g.key),
    ).toEqual(["pensum"]);
  });
});
