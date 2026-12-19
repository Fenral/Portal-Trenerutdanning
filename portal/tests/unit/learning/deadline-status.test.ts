import { describe, expect, it } from "vitest";

import {
  DEADLINE_STATUS_LABEL,
  deadlineStatus,
  deadlineStatusView,
} from "@/features/learning/deadline-status";

const now = new Date("2026-10-01T10:00:00Z");
const DAY = 24 * 60 * 60 * 1000;

describe("deadlineStatus", () => {
  it("er utløpt når fristen er passert", () => {
    expect(deadlineStatus({ deadline: new Date(now.getTime() - 1), now })).toBe(
      "overdue",
    );
  });

  it("er snart innen sju dager, også på selve fristdagen", () => {
    expect(
      deadlineStatus({ deadline: new Date(now.getTime() + 1000), now }),
    ).toBe("soon");
    expect(
      deadlineStatus({ deadline: new Date(now.getTime() + 7 * DAY), now }),
    ).toBe("soon");
  });

  it("er kommende etter sju dager", () => {
    expect(
      deadlineStatus({ deadline: new Date(now.getTime() + 8 * DAY), now }),
    ).toBe("upcoming");
  });

  it("levert og godkjent går foran fristen", () => {
    const past = new Date(now.getTime() - DAY).toISOString();
    expect(deadlineStatus({ deadline: past, now, submitted: true })).toBe(
      "submitted",
    );
    expect(
      deadlineStatus({ deadline: past, now, submitted: true, approved: true }),
    ).toBe("approved");
  });

  it("har ingen fristtilstand uten frist", () => {
    expect(deadlineStatus({ deadline: null, now })).toBeNull();
    expect(deadlineStatus({ deadline: null, now, approved: true })).toBe(
      "approved",
    );
  });

  it("gir samme ord og farge overalt", () => {
    expect(
      deadlineStatusView({ deadline: new Date(now.getTime() - DAY), now }),
    ).toEqual({ status: "overdue", label: "Utløpt", tone: "error" });
    expect(DEADLINE_STATUS_LABEL.soon).toBe("Frist snart");
  });
});

describe("requirementProgressLabel", () => {
  it("bruker én formulering for samlet fremdrift", async () => {
    const { requirementProgressLabel, requirementProgressRest } =
      await import("@/features/learning/progress");
    expect(requirementProgressLabel(3, 9)).toBe("3 av 9 krav for godkjenning");
    expect(`3${requirementProgressRest(9)}`).toBe(
      requirementProgressLabel(3, 9),
    );
  });
});
