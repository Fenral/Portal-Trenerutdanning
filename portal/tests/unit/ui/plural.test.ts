import { describe, expect, it } from "vitest";

import { countLabel } from "@/lib/plural";

describe("countLabel", () => {
  it("bøyer i entall ved nøyaktig én", () => {
    expect(countLabel(1, "ulest melding", "uleste meldinger")).toBe(
      "1 ulest melding",
    );
    expect(countLabel(1, "samling", "samlinger")).toBe("1 samling");
  });

  it("bruker flertall ellers, også ved null", () => {
    expect(countLabel(0, "samling", "samlinger")).toBe("0 samlinger");
    expect(countLabel(2, "samling", "samlinger")).toBe("2 samlinger");
  });
});
