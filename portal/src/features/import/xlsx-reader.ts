import { strFromU8, Unzip, UnzipInflate } from "fflate";

/**
 * Minimal XLSX-leser bygget på fflate, som motstykke til writeren i
 * features/reporting/xlsx.ts. Vi leser Checkins originaleksport, så parseren
 * må tåle det Excel faktisk produserer — ikke bare det vi selv skriver.
 *
 * Bevisste valg:
 * - Arket finnes via workbook-relasjonen. Excel navngir ikke alltid
 *   sheet1.xml, og en hardkodet sti ville feilet stille på ekte filer.
 * - Celler plasseres etter kolonnereferansen i `r`, aldri etter rekkefølge.
 *   Excel utelater tomme celler, og en posisjonsbasert leser ville forskjøvet
 *   hele rader — verste sort feil, fordi den ser ut som gyldige data.
 * - Tall leses som tekst. Fødselsår og telefonnummer skal ikke gjennom en
 *   flyttallskonvertering.
 */

/**
 * Grenser FØR og UNDER utpakking; en zip-bombe skal ikke nå minnet vårt.
 * Oppgitt størrelse avvises før dekomprimering; i tillegg telles faktiske
 * bytes under utpakking, fordi zip-headere kan lyve.
 */
const MAX_COMPRESSED_BYTES = 10 * 1024 * 1024;
const MAX_UNCOMPRESSED_BYTES = 80 * 1024 * 1024;
const MAX_ARCHIVE_ENTRIES = 200;
const MAX_ROWS = 20_000;
/** Checkins eksport har ~10 kolonner; 64 er romslig, ZZZZZZ1 er et angrep. */
const MAX_COLUMNS = 64;
/** Små puljer inn i utpakkeren, så bytebudsjettet kan avbryte tidlig. */
const PUSH_CHUNK_BYTES = 16 * 1024;

export function columnIndexFromRef(reference: string): number {
  const letters = /^([A-Z]+)/.exec(reference.toUpperCase())?.[1] ?? "A";
  let index = 0;
  for (const character of letters) {
    index = index * 26 + (character.charCodeAt(0) - 64);
  }
  return index - 1;
}

function decodeXmlEntities(value: string): string {
  return value
    .replaceAll("&lt;", "<")
    .replaceAll("&gt;", ">")
    .replaceAll("&quot;", '"')
    .replaceAll("&apos;", "'")
    .replaceAll(/&#(\d+);/g, (entity, code: string) => {
      // Utenfor Unicode-området kaster fromCodePoint RangeError — som ville
      // boblet ut til administratoren som en rå parserfeil. Behold entiteten
      // som tekst i stedet.
      const codePoint = Number(code);
      return codePoint <= 0x10ffff ? String.fromCodePoint(codePoint) : entity;
    })
    .replaceAll("&amp;", "&");
}

function textOf(fragment: string): string {
  const parts = [...fragment.matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g)].map(
    (match) => match[1],
  );
  return decodeXmlEntities(parts.join(""));
}

function parseSharedStrings(xml: string): string[] {
  return [...xml.matchAll(/<si\b[^>]*>([\s\S]*?)<\/si>/g)].map((match) =>
    textOf(match[1]),
  );
}

/** Arkets sti, funnet via workbook.xml.rels — ikke gjettet. */
function resolveSheetPath(files: Record<string, Uint8Array>): string {
  const workbook = files["xl/workbook.xml"];
  const rels = files["xl/_rels/workbook.xml.rels"];

  if (workbook && rels) {
    const relationId = /<sheet\b[^>]*r:id="([^"]+)"/.exec(
      strFromU8(workbook),
    )?.[1];
    if (relationId) {
      // relationId er angriperkontrollert tekst fra arkivet. Uescapet kunne
      // den smugle inn et katastrofalt backtracking-mønster (ReDoS) eller en
      // SyntaxError fra RegExp-konstruktøren.
      const escapedId = relationId.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const target = new RegExp(
        `<Relationship[^>]*Id="${escapedId}"[^>]*Target="([^"]+)"`,
      ).exec(strFromU8(rels))?.[1];
      if (target) {
        const normalized = target.replace(/^\/?(xl\/)?/, "");
        const candidate = `xl/${normalized}`;
        if (files[candidate]) return candidate;
      }
    }
  }

  const fallback = Object.keys(files).find((name) =>
    /^xl\/worksheets\/.+\.xml$/.test(name),
  );
  if (!fallback) {
    throw new Error("XLSX_NO_WORKSHEET: fant ingen ark i regnearket.");
  }
  return fallback;
}

/**
 * Strømmet utpakking med håndhevet budsjett. `unzipSync` ville pakket ut hele
 * arkivet FØR noen kontroll — zip-bomben har da allerede allokert minnet.
 * Her avvises oppgitt størrelse før dekomprimering, og faktiske bytes telles
 * underveis med avbrudd i det budsjettet sprenges.
 */
function unzipWithBudget(data: Uint8Array): Record<string, Uint8Array> {
  const files: Record<string, Uint8Array> = {};
  let entries = 0;
  let declaredBytes = 0;
  let unpackedBytes = 0;
  let limitError: Error | null = null;

  const rejectFile = (file: { ondata: unknown; terminate: () => void }) => {
    file.ondata = () => {};
    try {
      file.terminate();
    } catch {
      // Avvist fil; at opprydding feiler endrer ingenting.
    }
  };

  // Leseren bruker KUN disse oppføringene. Alt annet (typisk xl/media/*)
  // avvises før dekomprimering — ellers er bytebudsjettet i praksis et tak på
  // 80 MB søppel i minnet per samtidige forespørsel.
  const isRelevantEntry = (name: string) =>
    /^xl\/(workbook\.xml|_rels\/workbook\.xml\.rels|sharedStrings\.xml|worksheets\/[^/]+\.xml)$/.test(
      name,
    );

  const unzipper = new Unzip((file) => {
    if (limitError) {
      rejectFile(file);
      return;
    }

    if (!isRelevantEntry(file.name)) {
      rejectFile(file);
      return;
    }

    entries += 1;
    if (entries > MAX_ARCHIVE_ENTRIES) {
      limitError = new Error(
        "XLSX_TOO_MANY_ENTRIES: regnearket har for mange oppføringer.",
      );
      rejectFile(file);
      return;
    }

    // Oppgitt utpakket størrelse, kontrollert FØR dekomprimering starter.
    declaredBytes += file.originalSize ?? 0;
    if (declaredBytes > MAX_UNCOMPRESSED_BYTES) {
      limitError = new Error(
        "XLSX_TOO_LARGE: utpakket innhold er for stort.",
      );
      rejectFile(file);
      return;
    }

    const chunks: Uint8Array[] = [];
    file.ondata = (error, chunk, final) => {
      if (limitError) return;
      if (error) {
        limitError = new Error(
          "XLSX_INVALID: filen er ikke et regneark (.xlsx).",
        );
        return;
      }

      // Faktisk bytebudsjett — headere kan lyve om størrelsen.
      unpackedBytes += chunk.byteLength;
      if (unpackedBytes > MAX_UNCOMPRESSED_BYTES) {
        limitError = new Error(
          "XLSX_TOO_LARGE: utpakket innhold er for stort.",
        );
        rejectFile(file);
        return;
      }

      chunks.push(chunk);
      if (final) {
        const merged = new Uint8Array(
          chunks.reduce((sum, part) => sum + part.byteLength, 0),
        );
        let offset = 0;
        for (const part of chunks) {
          merged.set(part, offset);
          offset += part.byteLength;
        }
        files[file.name] = merged;
      }
    };
    file.start();
  });
  unzipper.register(UnzipInflate);

  try {
    for (
      let position = 0;
      position < data.byteLength && !limitError;
      position += PUSH_CHUNK_BYTES
    ) {
      const end = Math.min(position + PUSH_CHUNK_BYTES, data.byteLength);
      unzipper.push(data.subarray(position, end), end === data.byteLength);
    }
  } catch {
    if (limitError) throw limitError;
    throw new Error("XLSX_INVALID: filen er ikke et regneark (.xlsx).");
  }

  if (limitError) throw limitError;
  if (Object.keys(files).length === 0) {
    throw new Error("XLSX_INVALID: filen er ikke et regneark (.xlsx).");
  }
  return files;
}

/**
 * Radene i det første arket, som tekst. Tomme celler blir tomme strenger, slik
 * at kolonneposisjonen alltid stemmer.
 */
export function readWorkbookRows(data: Uint8Array): string[][] {
  if (data.byteLength > MAX_COMPRESSED_BYTES) {
    throw new Error("XLSX_TOO_LARGE: filen er for stor til å importeres.");
  }

  const files = unzipWithBudget(data);

  const sharedStrings = files["xl/sharedStrings.xml"]
    ? parseSharedStrings(strFromU8(files["xl/sharedStrings.xml"]))
    : [];

  const sheetXml = strFromU8(files[resolveSheetPath(files)]);
  const rows: string[][] = [];

  for (const rowMatch of sheetXml.matchAll(/<row\b[^>]*>([\s\S]*?)<\/row>/g)) {
    if (rows.length >= MAX_ROWS) {
      throw new Error("XLSX_TOO_MANY_ROWS: regnearket har for mange rader.");
    }

    const cells: string[] = [];
    for (const cellMatch of rowMatch[1].matchAll(
      /<c\b([^>]*)(?:\/>|>([\s\S]*?)<\/c>)/g,
    )) {
      const attributes = cellMatch[1];
      const body = cellMatch[2] ?? "";
      const reference = /r="([A-Z]+\d+)"/i.exec(attributes)?.[1];
      const type = /t="([^"]+)"/.exec(attributes)?.[1];

      let value: string;
      if (type === "s") {
        const index = Number(/<v>([\s\S]*?)<\/v>/.exec(body)?.[1] ?? "");
        value = sharedStrings[index] ?? "";
      } else if (type === "inlineStr") {
        value = textOf(body);
      } else if (type === "str") {
        value = decodeXmlEntities(/<v>([\s\S]*?)<\/v>/.exec(body)?.[1] ?? "");
      } else {
        value = decodeXmlEntities(/<v>([\s\S]*?)<\/v>/.exec(body)?.[1] ?? "");
      }

      const column = reference ? columnIndexFromRef(reference) : cells.length;
      // Grensen slår til FØR paddingen: en enslig celle i ZZZZZZ1 ville
      // ellers tvunget frem hundretalls millioner tomme celler.
      if (column >= MAX_COLUMNS) {
        throw new Error(
          "XLSX_TOO_MANY_COLUMNS: regnearket har for mange kolonner.",
        );
      }
      while (cells.length < column) cells.push("");
      cells[column] = value.trim();
    }

    rows.push(cells);
  }

  return rows;
}
