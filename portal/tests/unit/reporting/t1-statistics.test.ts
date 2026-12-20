import { describe, expect, it } from "vitest";

import { emptyAttendance } from "@/features/attendance/gate-data";
import type { CourseRunView } from "@/features/courses/portfolio";
import {
  aggregateTrainerOneStatistics,
  parseTrainerOneQuery,
  selectTrainerOneCourses,
  trainerOneStatisticsTable,
} from "@/features/reporting/t1-statistics";

function fact(
  input: Partial<{
    status: "active" | "withdrawn" | "completed" | "invited";
    progress: number;
    attendance: number;
    met: boolean;
    practice: boolean;
    complete: boolean;
  }>,
) {
  return {
    status: input.status ?? "active",
    progress: input.progress ?? 0,
    attendance: {
      ...emptyAttendance(),
      displayPercentage: input.attendance ?? 0,
      meetsRequirement: input.met ?? false,
    },
    practiceApproved: input.practice ?? false,
    complete: input.complete ?? false,
  };
}

function course(
  id: string,
  code: CourseRunView["templateCode"],
  year: number,
  place: string,
): CourseRunView {
  return {
    id,
    templateCode: code,
    title: `Trener ${code.slice(1)} · ${place}`,
    startYear: year,
    displayYear: String(year),
    locationName: place,
    sessions: [],
  };
}

const ID = (n: number) => `00000000-0000-0000-0000-00000000000${n}`;

describe("Trener 1-statistikk", () => {
  it("teller per kurs og vekter totalsnittet etter deltakere", () => {
    const stats = aggregateTrainerOneStatistics([
      {
        courseRunId: "a",
        place: "Fana GK",
        year: 2026,
        facts: [
          fact({
            progress: 100,
            attendance: 100,
            met: true,
            practice: true,
            complete: true,
          }),
          fact({ progress: 50, attendance: 60 }),
          fact({ status: "withdrawn", progress: 0 }),
        ],
      },
      {
        courseRunId: "b",
        place: "Oslo GK",
        year: 2026,
        facts: [fact({ progress: 0, attendance: 90, met: true })],
      },
    ]);

    expect(stats.courses[0]).toMatchObject({
      enrolled: 2,
      withdrawn: 1,
      completed: 1,
      attendanceMet: 1,
      practiceApproved: 1,
      averageProgress: 75,
      averageAttendance: 80,
    });
    expect(stats.total).toEqual({
      enrolled: 3,
      withdrawn: 1,
      completed: 1,
      attendanceMet: 2,
      practiceApproved: 1,
      averageProgress: 50,
      averageAttendance: 83,
    });
  });

  it("velger alle kurs i året uten valg, ellers bare de valgte", () => {
    const portfolio = [
      course(ID(1), "T1", 2026, "Oslo GK"),
      course(ID(2), "T1", 2026, "Fana GK"),
      course(ID(3), "T1", 2025, "Hof GK"),
      course(ID(4), "T2", 2026, "Elverum"),
    ];

    const all = selectTrainerOneCourses(portfolio, {
      year: null,
      courseIds: [],
    });
    expect(all.year).toBe(2026);
    expect(all.years).toEqual([2026, 2025]);
    expect(all.selected.map((c) => c.locationName)).toEqual([
      "Fana GK",
      "Oslo GK",
    ]);
    expect(all.isAll).toBe(true);

    const picked = selectTrainerOneCourses(portfolio, {
      year: 2026,
      courseIds: [ID(1), ID(4)],
    });
    expect(picked.selected.map((c) => c.id)).toEqual([ID(1)]);
    expect(picked.isAll).toBe(false);
  });

  it("lager en eksporttabell med totalrad", () => {
    const stats = aggregateTrainerOneStatistics([
      { courseRunId: "a", place: "Fana GK", year: 2026, facts: [fact({})] },
    ]);
    const table = trainerOneStatisticsTable(stats, {
      year: 2026,
      isAll: true,
      generatedAt: new Date("2026-12-19T08:00:00Z"),
    });
    expect(table.courseTitle).toBe("Trener 1 totalt 2026");
    expect(table.rows.at(-1)?.[0]).toBe("Totalt");
    expect(table.rows).toHaveLength(2);
  });

  it("leser bare gyldige kurs-id-er og år fra adressen", () => {
    const query = parseTrainerOneQuery(
      new URLSearchParams(`ar=2026&kurs=${ID(1)}&kurs=tull`),
    );
    expect(query).toEqual({
      year: 2026,
      courseIds: [ID(1)],
      allYears: false,
      level: "T1",
    });
    expect(
      parseTrainerOneQuery(new URLSearchParams("ar=alle&niva=t3")),
    ).toMatchObject({ year: null, allYears: true, level: "T3" });
  });

  it("viser alle år som standard på Trener 2 og 3", () => {
    const portfolio = [
      course(ID(1), "T2", 2026, "Elverum"),
      course(ID(2), "T2", 2025, "Elverum"),
      course(ID(3), "T1", 2026, "Oslo GK"),
    ];
    const t2 = selectTrainerOneCourses(
      portfolio,
      { year: null, courseIds: [] },
      "T2",
    );
    expect(t2.allYears).toBe(true);
    expect(t2.selected.map((c) => c.id)).toEqual([ID(1), ID(2)]);
    const oneYear = selectTrainerOneCourses(
      portfolio,
      { year: 2025, courseIds: [] },
      "T2",
    );
    expect(oneYear.selected.map((c) => c.id)).toEqual([ID(2)]);
  });
});
