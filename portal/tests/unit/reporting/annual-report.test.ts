import { strFromU8, unzipSync } from "fflate";
import { describe, expect, it } from "vitest";

import type { CourseRunView } from "@/features/courses/portfolio";
import {
  annualSummaryTable,
  annualYears,
  composeAnnualWorkbook,
  parseAnnualQuery,
} from "@/features/reporting/annual-report";
import { isCompleted } from "@/features/reporting/completed";
import {
  buildCompletionMatrix,
  type MatrixCourse,
} from "@/features/reporting/completion-matrix";
import { statisticsDefinition } from "@/features/reporting/definitions";
import { trainerOneStatisticsTable } from "@/features/reporting/t1-statistics";
import { uniqueSheetNames } from "@/features/reporting/xlsx";

const total = (enrolled: number, completed: number, attendance: number) => ({
  enrolled,
  withdrawn: 1,
  completed,
  attendanceMet: completed,
  practiceApproved: completed,
  averageProgress: 50,
  averageAttendance: attendance,
});

const course = (
  id: string,
  templateCode: CourseRunView["templateCode"],
  startYear: number,
): CourseRunView => ({
  id,
  templateCode,
  title: `${templateCode} ${startYear}`,
  startYear,
  displayYear: String(startYear),
  locationName: null,
  sessions: [],
});

describe("parseAnnualQuery", () => {
  it("tar med alt når ingenting er valgt", () => {
    const query = parseAnnualQuery(new URLSearchParams("ar=2026"));
    expect(query.year).toBe(2026);
    expect(query.levels).toEqual(["T1", "T2", "T3"]);
    expect(query.parts).toHaveLength(5);
    expect(query.detail).toBe("tema");
  });

  it("holder seg til valgene og ser bort fra ukjente", () => {
    const query = parseAnnualQuery(
      new URLSearchParams("niva=t1&niva=T9&innhold=nif&innhold=x&detalj=del"),
    );
    expect(query.year).toBeNull();
    expect(query.levels).toEqual(["T1"]);
    expect(query.parts).toEqual(["nif"]);
    expect(query.detail).toBe("del");
  });
});

describe("annualYears", () => {
  const portfolio = [course("a", "T1", 2026), course("b", "T3", 2027)];

  it("velger inneværende år foran et kull som ikke har startet", () => {
    expect(
      annualYears(portfolio, null, new Date("2026-12-30T12:00:00Z")),
    ).toEqual({ years: [2027, 2026], year: 2026 });
  });

  it("bruker det valgte året når det finnes kurs for det", () => {
    const today = new Date("2026-12-30T12:00:00Z");
    expect(annualYears(portfolio, 2027, today).year).toBe(2027);
    expect(annualYears(portfolio, 2019, today).year).toBe(2026);
  });
});

describe("annualSummaryTable", () => {
  it("summerer nivåene og veier snittet med antall påmeldte", () => {
    const table = annualSummaryTable(
      [
        { level: "T1", statistics: { courses: [], total: total(30, 15, 90) } },
        { level: "T2", statistics: { courses: [], total: total(10, 5, 50) } },
      ],
      2026,
      new Date("2026-12-30T12:00:00Z"),
    );
    expect(table.rows.at(-1)).toEqual(["Totalt", 0, 40, 20, 50, 80, 20, 20, 2]);
    expect(table.summary).toContain("Fullført: 20 av 40");
  });

  it("har ingen totalrad for ett nivå", () => {
    const table = annualSummaryTable(
      [{ level: "T3", statistics: { courses: [], total: total(4, 1, 70) } }],
      2026,
      new Date("2026-12-30T12:00:00Z"),
    );
    expect(table.rows).toEqual([["Trener 3", 0, 4, 1, 25, 70, 1, 1, 1]]);
  });
});

describe("composeAnnualWorkbook", () => {
  it("legger tabeller og oppmøtelister i samme fil", () => {
    const table = trainerOneStatisticsTable(
      { courses: [], total: total(1, 0, 0) },
      {
        year: 2026,
        isAll: true,
        generatedAt: new Date("2026-12-30T12:00:00Z"),
        level: "T2",
      },
    );
    const files = unzipSync(
      composeAnnualWorkbook({
        year: 2026,
        tables: [{ name: "Statistikk Trener 2", table }],
        nif: [
          {
            name: "NIF Fana GK",
            input: {
              courseName: "Trener 1 · Fana GK",
              courseIds: [],
              organizerName: "Norges Golfforbund",
              sessions: [
                {
                  id: "s1",
                  title: "Samling 1",
                  startsAt: "2026-04-24T08:00:00Z",
                  endsAt: "2026-04-24T15:00:00Z",
                  plannedMinutes: 420,
                },
              ],
              participants: [],
            },
          },
        ],
      }),
    );
    const workbook = strFromU8(files["xl/workbook.xml"]);
    expect(workbook).toContain('name="Statistikk Trener 2"');
    expect(workbook).toContain('name="NIF Fana GK"');
    expect(Object.keys(files)).toContain("xl/worksheets/sheet2.xml");
    // Overskriftsraden i tabellarket bruker stilen som finnes i NIF-stilarket.
    expect(strFromU8(files["xl/worksheets/sheet1.xml"])).toContain('s="10"');
    expect(strFromU8(files["xl/styles.xml"])).toContain('cellXfs count="12"');
  });
});

describe("titler per nivå", () => {
  it("kaller statistikken for Trener 2 og 3 det den er", () => {
    expect(statisticsDefinition("T1").label).toBe("Statistikk Trener 1");
    expect(statisticsDefinition("T2").label).toBe("Statistikk Trener 2");
    const table = trainerOneStatisticsTable(
      { courses: [], total: total(1, 0, 0) },
      { year: 2026, isAll: true, generatedAt: new Date(), level: "T3" },
    );
    expect(table.definition.label).toBe("Statistikk Trener 3");
  });
});

describe("uniqueSheetNames", () => {
  it("kutter til 31 tegn, fjerner ulovlige tegn og skiller like navn", () => {
    const names = uniqueSheetNames([
      "NIF Trener 3 2026/2027",
      "NIF Fana GK",
      "nif fana gk",
      "A".repeat(40),
    ]);
    expect(names[0]).toBe("NIF Trener 3 2026 2027");
    expect(names[2]).toBe("nif fana gk 2");
    expect(names[3]).toHaveLength(31);
  });
});

describe("én regel for fullført", () => {
  const matrixCourse: MatrixCourse = {
    courseRunId: "a",
    activities: [
      {
        id: "g1",
        title: "Kontrollspørsmål: Begreper",
        type: "lesson",
        moduleTitle: "Golfteknikk",
      },
      {
        id: "g2",
        title: "Kontrollspørsmål: Ballfluktslovene",
        type: "lesson",
        moduleTitle: "Golfteknikk",
      },
      { id: "i", title: "Impact", type: "lesson", moduleTitle: "Impact" },
    ],
    participants: [
      {
        enrollmentId: "e1",
        name: "Kari",
        email: "kari@example.no",
        club: null,
        complete: false,
        attendanceMet: true,
        attendancePercentage: 100,
        completed: ["g1"],
      },
    ],
  };

  it("diplom eller alle krav gir fullført", () => {
    expect(isCompleted({ meetsAllRequirements: false, settled: true })).toBe(
      true,
    );
    expect(isCompleted({ meetsAllRequirements: true, settled: false })).toBe(
      true,
    );
    expect(isCompleted({ meetsAllRequirements: false, settled: false })).toBe(
      false,
    );
  });

  it("den som har diplom, mangler ingenting selv om kurset har fått nye krav", () => {
    const labels = new Map([["a", "Fana"]]);
    const before = buildCompletionMatrix([matrixCourse], labels);
    expect(before.rows[0].complete).toBe(false);
    const after = buildCompletionMatrix([matrixCourse], labels, {
      settled: new Set(["e1"]),
    });
    expect(after.rows[0].complete).toBe(true);
    expect(after.rows[0].missing).toEqual([]);
  });

  it("deler pensum ned til hver del når det er valgt", () => {
    const matrix = buildCompletionMatrix(
      [matrixCourse],
      new Map([["a", "Fana"]]),
      { detail: "del" },
    );
    expect(matrix.columns.map((column) => column.label)).toEqual([
      "Oppmøte",
      "Golfteknikk: Begreper",
      "Golfteknikk: Ballfluktslovene",
      "Impact",
    ]);
    expect(matrix.rows[0].missing).toEqual([
      "Golfteknikk: Ballfluktslovene",
      "Impact",
    ]);
  });
});
