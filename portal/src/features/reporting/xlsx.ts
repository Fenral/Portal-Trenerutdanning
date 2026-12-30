import { strToU8, zipSync, type Zippable } from "fflate";

/**
 * Delt minimal XLSX-writer bygget på fflate. Brukes av både NIF-rapporten
 * og de generelle kursrapportene.
 */

export function escapeXml(value: string) {
  return (
    value
      // XML 1.0 forbyr disse kontrolltegnene; Excel avviser hele filen om de slipper inn.
      // eslint-disable-next-line no-control-regex
      .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "")
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;")
      .replaceAll("'", "&apos;")
  );
}

export function columnName(index: number) {
  let value = index;
  let result = "";
  while (value > 0) {
    value -= 1;
    result = String.fromCharCode(65 + (value % 26)) + result;
    value = Math.floor(value / 26);
  }
  return result;
}

export function textCell(
  column: number,
  row: number,
  value: string,
  style = 0,
) {
  return `<c r="${columnName(column)}${row}" s="${style}" t="inlineStr"><is><t xml:space="preserve">${escapeXml(value)}</t></is></c>`;
}

export function numberCell(
  column: number,
  row: number,
  value: number,
  style = 0,
) {
  return `<c r="${columnName(column)}${row}" s="${style}"><v>${Number(value.toFixed(2))}</v></c>`;
}

export function formulaCell(
  column: number,
  row: number,
  formula: string,
  style = 0,
) {
  return `<c r="${columnName(column)}${row}" s="${style}"><f>${escapeXml(formula)}</f></c>`;
}

export function rowXml(row: number, cells: readonly string[], height?: number) {
  const heightAttribute = height ? ` ht="${height}" customHeight="1"` : "";
  return `<row r="${row}"${heightAttribute}>${cells.join("")}</row>`;
}

const ROOT_RELS = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
  <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/>
  <Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/extended-properties" Target="docProps/app.xml"/>
</Relationships>`;

const APP_PROPERTIES = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties" xmlns:vt="http://schemas.openxmlformats.org/officeDocument/2006/docPropsVTypes"><Application>Trenerutdanning</Application></Properties>`;

export type WorkbookSheet = Readonly<{ name: string; worksheetXml: string }>;

export type WorkbookInput = Readonly<{
  sheetName: string;
  worksheetXml: string;
  stylesXml: string;
  title: string;
}>;

/**
 * Arknavn slik Excel godtar dem: høyst 31 tegn, ingen av tegnene \ / * ? : [ ],
 * og ingen like navn i samme arbeidsbok.
 */
export function uniqueSheetNames(labels: readonly string[]): string[] {
  const used = new Set<string>();
  return labels.map((label) => {
    const cleaned =
      label
        .replace(/[\\/*?:[\]]/g, " ")
        .replace(/\s+/g, " ")
        .trim() || "Ark";
    let name = cleaned.slice(0, 31).trim();
    for (let count = 2; used.has(name.toLocaleLowerCase("nb-NO")); count += 1) {
      const suffix = ` ${count}`;
      name = `${cleaned.slice(0, 31 - suffix.length).trim()}${suffix}`;
    }
    used.add(name.toLocaleLowerCase("nb-NO"));
    return name;
  });
}

/** Én arbeidsbok med ett eller flere ark som deler samme stilark. */
export function packageWorkbookSheets(
  input: Readonly<{
    sheets: readonly WorkbookSheet[];
    stylesXml: string;
    title: string;
  }>,
): Uint8Array<ArrayBuffer> {
  if (input.sheets.length === 0) throw new Error("WORKBOOK_REQUIRES_SHEET");
  const names = uniqueSheetNames(input.sheets.map((sheet) => sheet.name));
  const stylesId = input.sheets.length + 1;

  const contentTypes = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
  ${input.sheets
    .map(
      (_, index) =>
        `<Override PartName="/xl/worksheets/sheet${index + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`,
    )
    .join("\n  ")}
  <Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>
  <Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/>
  <Override PartName="/docProps/app.xml" ContentType="application/vnd.openxmlformats-officedocument.extended-properties+xml"/>
</Types>`;
  const workbookRels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  ${input.sheets
    .map(
      (_, index) =>
        `<Relationship Id="rId${index + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${index + 1}.xml"/>`,
    )
    .join("\n  ")}
  <Relationship Id="rId${stylesId}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
</Relationships>`;
  const workbookXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <bookViews><workbookView/></bookViews>
  <sheets>${names
    .map(
      (name, index) =>
        `<sheet name="${escapeXml(name)}" sheetId="${index + 1}" r:id="rId${index + 1}"/>`,
    )
    .join("")}</sheets>
  <calcPr calcId="191029" fullCalcOnLoad="1"/>
</workbook>`;
  const coreProperties = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">
  <dc:title>${escapeXml(input.title)}</dc:title><dc:creator>Trenerutdanning</dc:creator><cp:lastModifiedBy>Trenerutdanning</cp:lastModifiedBy>
  <dcterms:created xsi:type="dcterms:W3CDTF">2026-01-01T00:00:00Z</dcterms:created><dcterms:modified xsi:type="dcterms:W3CDTF">2026-01-01T00:00:00Z</dcterms:modified>
</cp:coreProperties>`;

  const stableMtime = new Date("2026-01-01T00:00:00.000Z");
  const file = (value: string): Zippable[string] => [
    strToU8(value),
    { level: 6, mtime: stableMtime },
  ];
  const files: Zippable = {
    "[Content_Types].xml": file(contentTypes),
    "_rels/.rels": file(ROOT_RELS),
    "docProps/app.xml": file(APP_PROPERTIES),
    "docProps/core.xml": file(coreProperties),
    "xl/workbook.xml": file(workbookXml),
    "xl/_rels/workbook.xml.rels": file(workbookRels),
    "xl/styles.xml": file(input.stylesXml),
  };
  input.sheets.forEach((sheet, index) => {
    files[`xl/worksheets/sheet${index + 1}.xml`] = file(sheet.worksheetXml);
  });

  return zipSync(files, { level: 6 }) as Uint8Array<ArrayBuffer>;
}

export function packageWorkbook(input: WorkbookInput): Uint8Array<ArrayBuffer> {
  return packageWorkbookSheets({
    sheets: [{ name: input.sheetName, worksheetXml: input.worksheetXml }],
    stylesXml: input.stylesXml,
    title: input.title,
  });
}
