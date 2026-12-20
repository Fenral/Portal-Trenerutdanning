import { describe, expect, it } from "vitest";

import { sortBySeverity } from "@/app/teacher/participants/participant-list";
import {
  followUpSignal,
  overduePracticeDeadlines,
  type FollowUpInput,
} from "@/features/pace/follow-up";

const NOW = new Date("2026-12-19T12:00:00Z");

function input(overrides: Partial<FollowUpInput> = {}): FollowUpInput {
  return {
    attendance: {
      rawRatio: 1,
      displayPercentage: 100,
      recordedSessionCount: 3,
    },
    overdueDeadlines: [],
    practice: [],
    plan: null,
    now: NOW,
    ...overrides,
  };
}

describe("followUpSignal", () => {
  it("er «I rute» uten grunner, selv med progresjon litt bak planen", () => {
    // Saken som utløste omleggingen: 77 % og fullt oppmøte var «Litt bak».
    const signal = followUpSignal(
      input({ plan: { actual: 77, recommended: 84, redLag: 15 } }),
    );
    expect(signal).toMatchObject({ level: "ok", label: "I rute", reasons: [] });
  });

  it("flagger oppmøte under 80 % over flere samlinger og viser prosenten", () => {
    const signal = followUpSignal(
      input({
        attendance: {
          rawRatio: 0.6,
          displayPercentage: 60,
          recordedSessionCount: 3,
        },
      }),
    );
    expect(signal.level).toBe("followUp");
    expect(signal.label).toBe("Må følges opp");
    expect(signal.reasons.map((reason) => reason.text)).toEqual([
      "Oppmøte 60 %",
    ]);
  });

  it("holder én ført samling under kravet på «Litt bak»", () => {
    const signal = followUpSignal(
      input({
        attendance: {
          rawRatio: 0.5,
          displayPercentage: 50,
          recordedSessionCount: 1,
        },
      }),
    );
    expect(signal.level).toBe("watch");
  });

  it("sier ingenting om oppmøte før noen samling er ført", () => {
    const signal = followUpSignal(
      input({
        attendance: {
          rawRatio: 0,
          displayPercentage: 0,
          recordedSessionCount: 0,
        },
      }),
    );
    expect(signal.level).toBe("ok");
  });

  it("gir en uke nåde på en utløpt frist, deretter «Må følges opp»", () => {
    const fresh = followUpSignal(
      input({
        overdueDeadlines: [
          { title: "Periodeplan", deadline: "2026-12-16T22:59:00Z" },
        ],
      }),
    );
    expect(fresh.level).toBe("watch");
    expect(fresh.reasons[0]?.text).toBe("1 frist utløpt");

    const old = followUpSignal(
      input({
        overdueDeadlines: [
          { title: "Periodeplan", deadline: "2026-10-15T21:59:00Z" },
          { title: "Video", deadline: "2026-12-16T22:59:00Z" },
        ],
      }),
    );
    expect(old.level).toBe("followUp");
    expect(old.reasons[0]?.text).toBe("2 frister utløpt");
    expect(old.reasons[0]?.detail).toContain("Periodeplan");
  });

  it("melder praksis langt bak når fristen nærmer seg", () => {
    const signal = followUpSignal(
      input({
        practice: [
          {
            title: "Klubbpraksis",
            requiredMinutes: 45 * 60,
            loggedMinutes: 12 * 60,
            deadlineOn: "2027-01-05",
          },
        ],
      }),
    );
    expect(signal.level).toBe("watch");
    expect(signal.reasons[0]?.text).toBe("Praksis 12 av 45 t");
  });

  it("ser bort fra praksis med god tid igjen", () => {
    const signal = followUpSignal(
      input({
        practice: [
          {
            title: "Klubbpraksis",
            requiredMinutes: 45 * 60,
            loggedMinutes: 0,
            deadlineOn: "2027-06-01",
          },
        ],
      }),
    );
    expect(signal.level).toBe("ok");
  });

  it("melder progresjon langt bak tempoplanen som «Litt bak»", () => {
    const signal = followUpSignal(
      input({ plan: { actual: 40, recommended: 84, redLag: 15 } }),
    );
    expect(signal.level).toBe("watch");
    expect(signal.reasons[0]?.text).toBe("Progresjon 40 %, plan 84 %");
  });

  it("merker ikke progresjon når hele kullet ligger bak planen", () => {
    // Demokullet: planen sier 84 %, medianen er 15 %. Da er planen for
    // streng, og bare de som også ligger klart bak de andre merkes.
    const typical = followUpSignal(
      input({
        plan: { actual: 10, recommended: 84, redLag: 15, cohortMedian: 15 },
      }),
    );
    expect(typical.level).toBe("ok");

    const outlier = followUpSignal(
      input({
        plan: { actual: 5, recommended: 84, redLag: 15, cohortMedian: 40 },
      }),
    );
    expect(outlier.level).toBe("watch");
    expect(outlier.reasons[0]?.kind).toBe("progress");
  });

  it("legger den alvorligste grunnen først", () => {
    const signal = followUpSignal(
      input({
        attendance: {
          rawRatio: 0.7,
          displayPercentage: 70,
          recordedSessionCount: 4,
        },
        plan: { actual: 30, recommended: 84, redLag: 15 },
      }),
    );
    expect(signal.reasons.map((reason) => reason.kind)).toEqual([
      "attendance",
      "progress",
    ]);
  });

  it("flagger bare et mindretall i et normalt kull", () => {
    const cohort: FollowUpInput[] = [
      ...Array.from({ length: 16 }, (_, index) =>
        input({
          attendance: {
            rawRatio: 0.85 + (index % 3) * 0.05,
            displayPercentage: 85 + (index % 3) * 5,
            recordedSessionCount: 3,
          },
          plan: { actual: 60 + index, recommended: 84, redLag: 15 },
        }),
      ),
      input({
        attendance: {
          rawRatio: 0.5,
          displayPercentage: 50,
          recordedSessionCount: 3,
        },
      }),
      input({
        overdueDeadlines: [
          { title: "Periodeplan", deadline: "2026-10-15T21:59:00Z" },
        ],
      }),
      input({ plan: { actual: 20, recommended: 84, redLag: 15 } }),
    ];
    const flagged = cohort
      .map(followUpSignal)
      .filter((signal) => signal.level === "followUp");
    expect(flagged).toHaveLength(2);
  });
});

describe("overduePracticeDeadlines", () => {
  it("regner utløpt praksisfrist uten nok timer som utløpt frist", () => {
    expect(
      overduePracticeDeadlines(
        [
          {
            title: "Klubbpraksis",
            requiredMinutes: 2700,
            loggedMinutes: 600,
            deadlineOn: "2026-11-01",
          },
          {
            title: "Ferdig ført",
            requiredMinutes: 2700,
            loggedMinutes: 2700,
            deadlineOn: "2026-11-01",
          },
        ],
        NOW,
      ),
    ).toEqual([{ title: "Klubbpraksis", deadline: "2026-11-01T23:59:59Z" }]);
  });
});

describe("sortBySeverity", () => {
  it("sorterer alvorligst først, og manglende krav før alvorlighet", () => {
    const ok = followUpSignal(input());
    const watch = followUpSignal(
      input({ plan: { actual: 40, recommended: 84, redLag: 15 } }),
    );
    const followUp = followUpSignal(
      input({
        attendance: {
          rawRatio: 0.5,
          displayPercentage: 50,
          recordedSessionCount: 3,
        },
      }),
    );
    const rows = [
      { id: "a", signal: ok, kravActivity: null },
      { id: "b", signal: followUp, kravActivity: null },
      { id: "c", signal: watch, kravActivity: null },
    ];
    expect(sortBySeverity(rows).map((row) => row.id)).toEqual(["b", "c", "a"]);

    const withKrav = [
      { id: "done", signal: followUp, kravActivity: { completed: true } },
      { id: "missing", signal: ok, kravActivity: { completed: false } },
    ];
    expect(sortBySeverity(withKrav).map((row) => row.id)).toEqual([
      "missing",
      "done",
    ]);
  });
});
