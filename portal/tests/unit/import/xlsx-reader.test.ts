import { deflateSync, strToU8, zipSync } from "fflate";
import { describe, expect, it } from "vitest";

import { readWorkbookRows } from "@/features/import/xlsx-reader";

function u16(value: number): number[] {
  return [value & 0xff, (value >> 8) & 0xff];
}

function u32(value: number): number[] {
  return [
    value & 0xff,
    (value >>> 8) & 0xff,
    (value >>> 16) & 0xff,
    (value >>> 24) & 0xff,
  ];
}

/**
 * Hånd-bygget zip der den OPPGITTE utpakkede størrelsen kan avvike fra
 * virkeligheten. zipSync skriver alltid sannheten, så en zip-bombe som lyver
 * (eller varsler ærlig om enorm ekspansjon) må bygges byte for byte.
 */
function rawZip(
  entries: readonly {
    name: string;
    payload: Uint8Array;
    declaredSize: number;
  }[],
): Uint8Array {
  const chunks: Uint8Array[] = [];
  const central: number[] = [];
  let offset = 0;

  for (const { name, payload, declaredSize } of entries) {
    const nameBytes = [...strToU8(name)];
    const localHeader = new Uint8Array([
      0x50,
      0x4b,
      0x03,
      0x04,
      ...u16(20),
      ...u16(0),
      ...u16(8),
      ...u16(0),
      ...u16(0),
      ...u32(0),
      ...u32(payload.byteLength),
      ...u32(declaredSize),
      ...u16(nameBytes.length),
      ...u16(0),
      ...nameBytes,
    ]);
    central.push(
      0x50,
      0x4b,
      0x01,
      0x02,
      ...u16(20),
      ...u16(20),
      ...u16(0),
      ...u16(8),
      ...u16(0),
      ...u16(0),
      ...u32(0),
      ...u32(payload.byteLength),
      ...u32(declaredSize),
      ...u16(nameBytes.length),
      ...u16(0),
      ...u16(0),
      ...u16(0),
      ...u16(0),
      ...u32(0),
      ...u32(offset),
      ...nameBytes,
    );
    chunks.push(localHeader, payload);
    offset += localHeader.byteLength + payload.byteLength;
  }

  chunks.push(
    new Uint8Array(central),
    new Uint8Array([
      0x50,
      0x4b,
      0x05,
      0x06,
      ...u16(0),
      ...u16(0),
      ...u16(entries.length),
      ...u16(entries.length),
      ...u32(central.length),
      ...u32(offset),
      ...u16(0),
    ]),
  );

  const total = chunks.reduce((sum, chunk) => sum + chunk.byteLength, 0);
  const out = new Uint8Array(total);
  let position = 0;
  for (const chunk of chunks) {
    out.set(chunk, position);
    position += chunk.byteLength;
  }
  return out;
}

/**
 * Fiksturene bygges med avvikende arkreferanse, delte OG inline strenger, og
 * sparsomme rader — altså det parseren IKKE kan anta. En fikstur som speiler
 * parserens egne antakelser beviser ingenting.
 */
function buildWorkbook(
  options: Readonly<{
    sheetPath?: string;
    sharedStrings?: readonly string[];
    sheetXml: string;
  }>,
): Uint8Array {
  const sheetPath = options.sheetPath ?? "xl/worksheets/ark-1.xml";
  const files: Record<string, Uint8Array> = {
    "[Content_Types].xml": strToU8("<Types/>"),
    "_rels/.rels": strToU8(
      `<Relationships><Relationship Id="rId1" Target="xl/workbook.xml"/></Relationships>`,
    ),
    "xl/workbook.xml": strToU8(
      `<workbook><sheets><sheet name="Deltakere" sheetId="1" r:id="rId7"/></sheets></workbook>`,
    ),
    "xl/_rels/workbook.xml.rels": strToU8(
      `<Relationships><Relationship Id="rId7" Target="${sheetPath.replace("xl/", "")}"/></Relationships>`,
    ),
    [sheetPath]: strToU8(options.sheetXml),
  };

  if (options.sharedStrings) {
    files["xl/sharedStrings.xml"] = strToU8(
      `<sst>${options.sharedStrings.map((value) => `<si><t>${value}</t></si>`).join("")}</sst>`,
    );
  }

  return zipSync(files);
}

describe("readWorkbookRows", () => {
  it("finner arket via workbook-relasjonen, ikke via sheet1.xml", () => {
    const workbook = buildWorkbook({
      sheetPath: "xl/worksheets/et-annet-navn.xml",
      sharedStrings: ["Navn", "Kari"],
      sheetXml: `<worksheet><sheetData>
        <row r="1"><c r="A1" t="s"><v>0</v></c></row>
        <row r="2"><c r="A2" t="s"><v>1</v></c></row>
      </sheetData></worksheet>`,
    });

    expect(readWorkbookRows(workbook)).toEqual([["Navn"], ["Kari"]]);
  });

  it("leser delte strenger", () => {
    const workbook = buildWorkbook({
      sharedStrings: ["Epost", "kari@klubb.no"],
      sheetXml: `<worksheet><sheetData>
        <row r="1"><c r="A1" t="s"><v>0</v></c></row>
        <row r="2"><c r="A2" t="s"><v>1</v></c></row>
      </sheetData></worksheet>`,
    });

    expect(readWorkbookRows(workbook)[1]).toEqual(["kari@klubb.no"]);
  });

  it("leser inline strenger", () => {
    const workbook = buildWorkbook({
      sheetXml: `<worksheet><sheetData>
        <row r="1"><c r="A1" t="inlineStr"><is><t>Navn</t></is></c></row>
      </sheetData></worksheet>`,
    });

    expect(readWorkbookRows(workbook)).toEqual([["Navn"]]);
  });

  it("plasserer sparsomme celler etter kolonnereferansen, ikke rekkefølgen", () => {
    // B mangler i rad 2; verdien i C skal IKKE gli inn i B.
    const workbook = buildWorkbook({
      sheetXml: `<worksheet><sheetData>
        <row r="1">
          <c r="A1" t="inlineStr"><is><t>A</t></is></c>
          <c r="B1" t="inlineStr"><is><t>B</t></is></c>
          <c r="C1" t="inlineStr"><is><t>C</t></is></c>
        </row>
        <row r="2">
          <c r="A2" t="inlineStr"><is><t>a2</t></is></c>
          <c r="C2" t="inlineStr"><is><t>c2</t></is></c>
        </row>
      </sheetData></worksheet>`,
    });

    expect(readWorkbookRows(workbook)[1]).toEqual(["a2", "", "c2"]);
  });

  it("håndterer kolonner forbi Z", () => {
    const workbook = buildWorkbook({
      sheetXml: `<worksheet><sheetData>
        <row r="1"><c r="AB1" t="inlineStr"><is><t>langt ute</t></is></c></row>
      </sheetData></worksheet>`,
    });

    expect(readWorkbookRows(workbook)[0]?.[27]).toBe("langt ute");
  });

  it("leser tall som tekst uten å miste presisjon", () => {
    const workbook = buildWorkbook({
      sheetXml: `<worksheet><sheetData>
        <row r="1"><c r="A1"><v>1978</v></c></row>
      </sheetData></worksheet>`,
    });

    expect(readWorkbookRows(workbook)[0]).toEqual(["1978"]);
  });

  it("avviser arkiv med for mange relevante oppføringer", () => {
    const files: Record<string, Uint8Array> = {};
    for (let index = 0; index < 300; index += 1) {
      files[`xl/worksheets/fil-${index}.xml`] = strToU8("<x/>");
    }

    expect(() => readWorkbookRows(zipSync(files))).toThrowError(/oppføringer/i);
  });

  it("bufrer aldri oppføringer leseren ikke bruker (xl/media m.m.)", () => {
    const files: Record<string, Uint8Array> = {
      "xl/workbook.xml": strToU8(
        `<workbook><sheets><sheet name="D" sheetId="1" r:id="rId7"/></sheets></workbook>`,
      ),
      "xl/_rels/workbook.xml.rels": strToU8(
        `<Relationships><Relationship Id="rId7" Target="worksheets/ark.xml"/></Relationships>`,
      ),
      "xl/worksheets/ark.xml": strToU8(
        `<worksheet><sheetData><row r="1"><c r="A1" t="inlineStr"><is><t>Navn</t></is></c></row></sheetData></worksheet>`,
      ),
      // 1 MB nuller — komprimerer godt, ville bufret 1 MB om den ble lest.
      "xl/media/fyll.png": new Uint8Array(1024 * 1024),
    };
    // 250 irrelevante oppføringer: over MAX_ARCHIVE_ENTRIES om de ble talt.
    for (let index = 0; index < 250; index += 1) {
      files[`xl/media/bilde-${index}.png`] = strToU8("png");
    }

    expect(readWorkbookRows(zipSync(files))).toEqual([["Navn"]]);
  });

  it("tåler regex-metategn i arkivets relasjons-id", () => {
    // relationId hentes rått fra xl/workbook.xml — angriperkontrollert tekst.
    // Uescapet i `new RegExp(...)` er «rId(1» et uavsluttet gruppeuttrykk, og
    // leseren feller hele importen med en rå SyntaxError i stedet for å lese
    // filen. Samme hull tar imot et katastrofalt backtracking-mønster.
    const workbook = zipSync({
      "xl/workbook.xml": strToU8(
        `<workbook><sheets><sheet name="D" sheetId="1" r:id="rId(1"/></sheets></workbook>`,
      ),
      "xl/_rels/workbook.xml.rels": strToU8(
        `<Relationships><Relationship Id="rId(1" Target="worksheets/ark.xml"/></Relationships>`,
      ),
      "xl/worksheets/ark.xml": strToU8(
        `<worksheet><sheetData><row r="1"><c r="A1" t="inlineStr"><is><t>Navn</t></is></c></row></sheetData></worksheet>`,
      ),
    });

    expect(readWorkbookRows(workbook)).toEqual([["Navn"]]);
  });

  it("beholder numerisk entitet utenfor Unicode som tekst", () => {
    // String.fromCodePoint kaster RangeError over 0x10FFFF. Én slik celle
    // ville boblet ut som en ubehandlet parserfeil hos administratoren.
    const workbook = buildWorkbook({
      sharedStrings: ["&#99999999;"],
      sheetXml: `<worksheet><sheetData>
        <row r="1"><c r="A1" t="s"><v>0</v></c></row>
      </sheetData></worksheet>`,
    });

    expect(readWorkbookRows(workbook)).toEqual([["&#99999999;"]]);
  });

  it("avviser en fil som ikke er et regneark", () => {
    expect(() =>
      readWorkbookRows(strToU8("dette er ikke en zip")),
    ).toThrowError(/regneark/i);
  });

  it("avviser zip-bombe på oppgitt størrelse, uten å dekomprimere innholdet", () => {
    // Én oppføring som varsler 90 MB utpakket. Nyttelasten er søppel som ikke
    // KAN dekomprimeres — når avvisningen skjer før utpakking, ser parseren
    // aldri det. En parser som pakker ut først, snubler i søppelet og gir feil
    // feilmelding.
    const bomb = rawZip([
      {
        name: "xl/worksheets/bombe.xml",
        payload: strToU8("dette er ikke en deflate-strøm"),
        declaredSize: 90 * 1024 * 1024,
      },
    ]);

    expect(() => readWorkbookRows(bomb)).toThrowError(/for stor/i);
  });

  it("avviser zip-bombe på faktisk bytebudsjett når oppgitt størrelse lyver", () => {
    // 100 MB nuller komprimerer til ~100 KB, og headeren PÅSTÅR 500 byte.
    // Da hjelper ingen forhåndssjekk — utpakkingen må selv telle bytes og
    // avbryte ved budsjettet.
    const bomb = rawZip([
      {
        name: "xl/worksheets/bombe.xml",
        payload: deflateSync(new Uint8Array(100 * 1024 * 1024), { level: 1 }),
        declaredSize: 500,
      },
    ]);

    expect(() => readWorkbookRows(bomb)).toThrowError(/for stor/i);
  }, 30_000);

  it("avviser cellereferanser langt ute i stedet for å padde radene", () => {
    // ZZZZ1/ZZZZZZ1 er lovlige referanser i formatet, men en liten fil med en
    // slik celle ville tvunget frem hundretusener til hundretalls millioner
    // tomme celler. Grensen må slå til FØR paddingen, ikke etter.
    const cellFarOut = (reference: string) =>
      buildWorkbook({
        sheetXml: `<worksheet><sheetData>
          <row r="1"><c r="${reference}" t="inlineStr"><is><t>x</t></is></c></row>
        </sheetData></worksheet>`,
      });

    expect(() => readWorkbookRows(cellFarOut("ZZZZ1"))).toThrowError(
      /kolonner/i,
    );
    expect(() => readWorkbookRows(cellFarOut("ZZZZZZ1"))).toThrowError(
      /kolonner/i,
    );
  });
});
