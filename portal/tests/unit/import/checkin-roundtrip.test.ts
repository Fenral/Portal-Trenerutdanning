import { describe, expect, it } from "vitest";

import {
  planCheckinImport,
  type CheckinPerson,
} from "@/features/import/checkin-plan";
import { readWorkbookRows } from "@/features/import/xlsx-reader";
import { packageWorkbook, rowXml, textCell } from "@/features/reporting/xlsx";

/**
 * ADM-02s kontraktsbevis: en EKTE .xlsx-fil, bygget med portalens egen writer,
 * lest av parseren og planlagt to ganger. Andre kjøring skal gi null endringer.
 *
 * Fiksturen bruker delte kolonnenavn, sparsomme celler (rad uten fødselsår) og
 * en tom rad nederst — det Excel faktisk produserer.
 */
function buildCheckinFile(
  dataRows: readonly (readonly string[])[] = [
    ["Ola", "Hansen", "ola@klubb.no", "Oslo GK", "1985"],
    ["Kari", "Nordmann", "kari@klubb.no", "Losby GK", ""],
  ],
): Uint8Array {
  const rows = [
    ["Fornavn", "Etternavn", "E-post", "Klubb", "Fødselsår"],
    ...dataRows,
    ["", "", "", "", ""],
  ];

  const worksheetXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>${rows
    .map((cells, index) =>
      rowXml(
        index + 1,
        cells.flatMap((value, column) =>
          value === "" ? [] : [textCell(column + 1, index + 1, value)],
        ),
      ),
    )
    .join("")}</sheetData></worksheet>`;

  return packageWorkbook({
    sheetName: "Deltakere",
    worksheetXml,
    stylesXml: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="1"><font/></fonts><fills count="1"><fill/></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="1"><xf/></cellXfs></styleSheet>`,
    title: "Checkin-eksport",
  });
}

describe("ADM-02: Checkin-import fra en ekte .xlsx", () => {
  it("leser filen, og andre gangs import gir null endringer", () => {
    const file = buildCheckinFile();
    const sheet = readWorkbookRows(file);

    // Parseren må ha forstått filen før planen betyr noe.
    expect(sheet[0]).toEqual([
      "Fornavn",
      "Etternavn",
      "E-post",
      "Klubb",
      "Fødselsår",
    ]);
    // Kari-raden mangler fødselsår; kolonnen skal ikke forskyves.
    expect(sheet[2][2]).toBe("kari@klubb.no");

    const first = planCheckinImport(sheet, []);
    expect(first.counts).toMatchObject({
      ny: 2,
      oppdater: 0,
      uendret: 0,
      avvist: 0,
    });

    // Basen slik den ser ut etter at første import er utført.
    const afterApply: CheckinPerson[] = first.rows
      .filter((row) => row.person)
      .map((row) => ({ ...row.person!, enrolled: true }));

    const second = planCheckinImport(readWorkbookRows(file), afterApply);

    expect(second.counts.ny).toBe(0);
    expect(second.counts.oppdater).toBe(0);
    expect(second.counts.mulig_duplikat).toBe(0);
    expect(second.counts.avvist).toBe(0);
    expect(second.counts.uendret).toBe(2);
  });

  it("er idempotent også med duplikat i filen: planen lover bare det lagringen gjør", () => {
    // Samme e-post to ganger i samme fil, med motstridende klubb. Lagringen
    // (commit_checkin_import) skriver radene i rekkefølge — uten duplikatvern
    // ville forhåndsvisningen vist to «Ny», mens siste rad stille vant i basen.
    const file = buildCheckinFile([
      ["Ola", "Hansen", "ola@klubb.no", "Oslo GK", "1985"],
      ["Kari", "Nordmann", "kari@klubb.no", "Losby GK", "1990"],
      ["Ola", "Hansen", "ola@klubb.no", "Borre GK", "1985"],
    ]);

    const first = planCheckinImport(readWorkbookRows(file), []);
    expect(first.counts).toMatchObject({ ny: 2, oppdater: 0, avvist: 1 });

    // Basen etter gjennomføring: BARE «ny» og «oppdater» skrives — samme
    // filter som payload i actions.ts. Duplikatraden skal ikke ha nådd basen.
    const afterApply: CheckinPerson[] = first.rows
      .filter(
        (row) =>
          row.person && (row.status === "ny" || row.status === "oppdater"),
      )
      .map((row) => ({ ...row.person!, enrolled: true }));
    expect(afterApply.map((person) => person.email).sort()).toEqual([
      "kari@klubb.no",
      "ola@klubb.no",
    ]);
    expect(afterApply.find((p) => p.email === "ola@klubb.no")?.clubName).toBe(
      "Oslo GK",
    );

    const second = planCheckinImport(readWorkbookRows(file), afterApply);
    expect(second.counts.ny).toBe(0);
    expect(second.counts.oppdater).toBe(0);
    expect(second.counts.uendret).toBe(2);
    expect(second.counts.avvist).toBe(1);
  });

  it("tar aldri med verdien i en kolonne portalen ikke kjenner", () => {
    const worksheetXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>${rowXml(
      1,
      [
        textCell(1, 1, "Fornavn"),
        textCell(2, 1, "Etternavn"),
        textCell(3, 1, "E-post"),
        textCell(4, 1, "Klubb"),
        textCell(5, 1, "Personnummer"),
      ],
    )}${rowXml(2, [
      textCell(1, 2, "Ola"),
      textCell(2, 2, "Testesen"),
      textCell(3, 2, "ola@eksempel.invalid"),
      textCell(4, 2, "Hof GK"),
      textCell(5, 2, "00000000000"),
    ])}</sheetData></worksheet>`;

    const file = packageWorkbook({
      sheetName: "Deltakere",
      worksheetXml,
      stylesXml: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="1"><font/></fonts><fills count="1"><fill/></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="1"><xf/></cellXfs></styleSheet>`,
      title: "Checkin-eksport",
    });

    const plan = planCheckinImport(readWorkbookRows(file), []);
    expect(plan.rows[0].status).toBe("ny");
    expect(plan.unreadColumns).toEqual(["Personnummer"]);
    expect(JSON.stringify(plan)).not.toContain("00000000000");
  });
});
