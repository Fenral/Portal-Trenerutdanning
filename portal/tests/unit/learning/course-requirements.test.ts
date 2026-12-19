import { describe, expect, it } from "vitest";

import { buildRequirementInputs } from "@/features/learning/course-requirements";

const courseRunId = "run-1";

const activity = (
  overrides: Partial<Parameters<typeof buildRequirementInputs>[0][number]> = {},
) => ({
  id: "a1",
  title: "Refleksjonsnotat",
  activityType: "assignment" as const,
  completionMode: "assignment_review" as const,
  required: true,
  completed: false,
  accessState: "open" as const,
  ...overrides,
});

describe("buildRequirementInputs", () => {
  it("tar med praksis som krav uten frist og lenker til praksissiden", () => {
    const [requirement] = buildRequirementInputs(
      [
        activity({
          id: "p1",
          title: "Klubbpraksis",
          activityType: "practice",
          completionMode: "practice_review",
        }),
      ],
      new Map(),
      new Map(),
      courseRunId,
    );

    expect(requirement.deadline).toBeNull();
    expect(requirement.href).toBe("/student/practice?kurs=run-1");
  });

  it("lenker quiz til quizsiden og beholder fristen", () => {
    const [requirement] = buildRequirementInputs(
      [
        activity({
          id: "q1",
          title: "Kunnskapsprøve",
          activityType: "quiz",
          completionMode: "quiz_pass",
        }),
      ],
      new Map([["q1", "2026-10-01T22:00:00Z"]]),
      new Map(),
      courseRunId,
    );

    expect(requirement.href).toBe("/student/quiz/q1");
    expect(requirement.deadline?.toISOString()).toBe(
      "2026-10-01T22:00:00.000Z",
    );
  });

  it("videresender innsendingsstatus slik at innsendt arbeid ikke blir forfalt", () => {
    const [requirement] = buildRequirementInputs(
      [activity()],
      new Map([["a1", "2026-01-01T22:00:00Z"]]),
      new Map([["a1", "submitted"]]),
      courseRunId,
    );

    expect(requirement.submissionState).toBe("submitted");
  });

  it("utelater aktiviteter som verken er obligatoriske eller har frist", () => {
    const requirements = buildRequirementInputs(
      [
        activity({ id: "l1", activityType: "lesson", required: false }),
        activity({ id: "a2", required: true }),
      ],
      new Map(),
      new Map(),
      courseRunId,
    );

    expect(requirements.map((item) => item.activityId)).toEqual(["a2"]);
  });

  it("sender låste krav til aktivitetssiden som forklarer låsen", () => {
    const [requirement] = buildRequirementInputs(
      [activity({ id: "a3", accessState: "locked" })],
      new Map(),
      new Map(),
      courseRunId,
    );

    expect(requirement.href).toBe(
      `/student/courses/${courseRunId}/activities/a3`,
    );
  });
});

describe("buildRequirementInputs · lærerlenker", () => {
  it("lar kalleren bestemme lenkemålet uten å endre filtreringen", () => {
    const requirements = buildRequirementInputs(
      [
        activity({ id: "a1" }),
        activity({ id: "p1", activityType: "practice" }),
        activity({ id: "l1", activityType: "lesson", required: true }),
      ],
      new Map(),
      new Map(),
      courseRunId,
      (item) => `/teacher/participants?krav=${item.id}`,
    );

    expect(requirements.map((item) => item.href)).toEqual([
      "/teacher/participants?krav=a1",
      "/teacher/participants?krav=p1",
    ]);
  });
});
