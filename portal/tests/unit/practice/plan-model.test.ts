import { describe, expect, it } from "vitest";

import {
  canSubmitRequirement,
  countedMinutes,
  deadlineState,
  formatHours,
  summarizePlan,
  type PracticePlan,
  type PracticeRequirement,
} from "@/features/practice/plan-model";

function requirement(
  overrides: Partial<PracticeRequirement> = {},
): PracticeRequirement {
  return {
    id: "00000000-0000-0000-0000-000000000001",
    kind: "mandatory",
    title: "Praksis",
    description: "Minimum 25 timer.",
    minMinutes: null,
    maxPlanningPercent: 20,
    chosen: true,
    status: null,
    statusNote: null,
    statusAt: null,
    submittedNote: null,
    deliveryMinutes: 0,
    planningMinutes: 0,
    entryCount: 0,
    ...overrides,
  };
}

function plan(
  requirements: PracticeRequirement[],
  minutes: number[],
): PracticePlan {
  return {
    activityId: "00000000-0000-0000-0000-0000000000a1",
    activityTitle: "Praksis i klubb",
    enrollmentId: "00000000-0000-0000-0000-0000000000e1",
    courseRunId: "00000000-0000-0000-0000-0000000000c1",
    studentName: "Deltaker",
    requiredMinutes: 45 * 60,
    electivesRequired: 2,
    deadlineOn: "2026-11-01",
    nextReviewOn: "2027-02-01",
    targetGroups: [],
    submissionStatus: null,
    supervisor: null,
    requirements,
    entries: minutes.map((value, index) => ({
      id: `00000000-0000-0000-0000-${String(index).padStart(12, "0")}`,
      occurredOn: "2026-05-01",
      minutes: value,
      category: "delivery",
      theme: "Økt",
      targetGroup: "Barn",
      requirementId: null,
      createdAt: "2026-05-01T18:00:00Z",
    })),
  };
}

describe("praksis i klubb", () => {
  it("lar planlegging telle bare inntil 20 % av minimumet", () => {
    const praksis = requirement({
      minMinutes: 25 * 60,
      deliveryMinutes: 20 * 60,
      planningMinutes: 8 * 60,
      entryCount: 10,
    });
    expect(countedMinutes(praksis)).toBe(25 * 60);
    expect(canSubmitRequirement(praksis)).toBe(true);
    expect(canSubmitRequirement({ ...praksis, deliveryMinutes: 19 * 60 })).toBe(
      false,
    );
  });

  it("krever minst én økt og et valg før et valgfritt krav kan sendes", () => {
    const valgfritt = requirement({ kind: "elective", entryCount: 0 });
    expect(canSubmitRequirement(valgfritt)).toBe(false);
    expect(canSubmitRequirement({ ...valgfritt, entryCount: 1 })).toBe(true);
    expect(
      canSubmitRequirement({ ...valgfritt, entryCount: 1, chosen: false }),
    ).toBe(false);
  });

  it("sier hva som mangler før hele praksisen kan sendes", () => {
    const summary = summarizePlan(
      plan(
        [
          requirement({ status: "approved" }),
          requirement({ id: "o", title: "Observert økt", status: "submitted" }),
          requirement({ id: "v1", kind: "elective", status: "approved" }),
          requirement({ id: "v2", kind: "elective", chosen: false }),
        ],
        [30 * 60, 4 * 60 + 30],
      ),
    );
    expect(summary.missing).toEqual([
      "10,5 t til totalen",
      "Observert økt godkjent",
      "1 valgfritt krav godkjent",
    ]);
    expect(summary.readyToSubmit).toBe(false);
  });

  it("er klar når alt er godkjent og totalen er nådd", () => {
    const summary = summarizePlan(
      plan(
        [
          requirement({ status: "approved" }),
          requirement({ id: "v1", kind: "elective", status: "approved" }),
          requirement({ id: "v2", kind: "elective", status: "approved" }),
        ],
        [45 * 60],
      ),
    );
    expect(summary.readyToSubmit).toBe(true);
  });

  it("viser neste godkjenning 1. februar når fristen 1. november er passert", () => {
    const base = { deadlineOn: "2026-11-01", nextReviewOn: "2027-02-01" };
    expect(deadlineState(base, "2026-10-01")).toEqual({
      state: "open",
      date: "2026-11-01",
      daysLeft: 31,
    });
    expect(deadlineState(base, "2026-12-16")).toMatchObject({
      state: "passed",
      date: "2027-02-01",
    });
  });

  it("skriver timer med komma", () => {
    expect(formatHours(31 * 60 + 30)).toBe("31,5");
    expect(formatHours(45 * 60)).toBe("45");
  });
});
