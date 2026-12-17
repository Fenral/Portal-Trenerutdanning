import { describe, expect, it } from "vitest";

import {
  describeReviewDecision,
  type ReviewDecisionAction,
} from "./review-decision";

// LÆR-07/STU-08: dekker uttømmende alle fire verdiene i ReviewRow["action"]
// (request_revision/approve/grade/reopen) — hver skal ha sin egen, riktige
// etikett, aldri arve "Bedt om utbedring" fra en nabo-gren.
const allActions: readonly ReviewDecisionAction[] = [
  "request_revision",
  "approve",
  "grade",
  "reopen",
];

describe("describeReviewDecision", () => {
  it("viser godkjent for approve", () => {
    expect(describeReviewDecision("approve", "pass_fail", "approved")).toEqual({
      label: "Godkjent",
      tone: "success",
    });
  });

  it("viser faktisk bokstavkarakter for grade, A–E som bestått", () => {
    for (const value of ["A", "B", "C", "D", "E"] as const) {
      expect(describeReviewDecision("grade", "letter", value)).toEqual({
        label: `Karakter ${value}`,
        tone: "success",
      });
    }
  });

  it("viser F som stryk, ikke som utbedring", () => {
    expect(describeReviewDecision("grade", "letter", "F")).toEqual({
      label: "Karakter F",
      tone: "error",
    });
  });

  it("faller tilbake til nøytral 'Vurdert' når karakteren mangler", () => {
    expect(describeReviewDecision("grade", null, null)).toEqual({
      label: "Vurdert",
      tone: "info",
    });
    expect(describeReviewDecision("grade", "pass_fail", "approved")).toEqual({
      label: "Vurdert",
      tone: "info",
    });
  });

  it("viser utbedring som utbedring", () => {
    expect(describeReviewDecision("request_revision", null, null)).toEqual({
      label: "Må utbedres",
      tone: "warning",
    });
  });

  it("skiller reopen fra en ordinær utbedringsbestilling", () => {
    const reopen = describeReviewDecision("reopen", "letter", "B");
    expect(reopen.label).not.toBe("Må utbedres");
    expect(reopen).toEqual({
      label: "Åpnet på nytt for ny vurdering",
      tone: "neutral",
    });
  });

  it("dekker samtlige fire handlinger uten å falle tilbake på default", () => {
    for (const action of allActions) {
      const result = describeReviewDecision(action, null, null);
      expect(result.label.length).toBeGreaterThan(0);
    }
  });

  it("gir en nøytral, aldri en feilaktig, etikett for en ukjent handling", () => {
    // Runtime-data (f.eks. fra en fremtidig DB-verdi) kan omgå TS-typen.
    const unknownAction = "unknown_future_action" as ReviewDecisionAction;
    expect(describeReviewDecision(unknownAction, null, null)).toEqual({
      label: "Ukjent vedtak",
      tone: "neutral",
    });
  });
});
