import { describe, expect, it } from "vitest";

import { sortDemoParticipants } from "@/features/demo/participants";

describe("demo participants", () => {
  it("keeps the three named demo stories at the top", () => {
    const participants = [
      { name: "Selma Dahl" },
      { name: "Jonas «henger etter»" },
      { name: "Kari Ferdig" },
      { name: "Trond «50%»" },
      { name: "Ada Åsen" },
    ];

    expect(
      sortDemoParticipants(participants, (participant) => participant.name).map(
        (participant) => participant.name,
      ),
    ).toEqual([
      "Kari Ferdig",
      "Trond «50%»",
      "Jonas «henger etter»",
      "Ada Åsen",
      "Selma Dahl",
    ]);
  });
});
