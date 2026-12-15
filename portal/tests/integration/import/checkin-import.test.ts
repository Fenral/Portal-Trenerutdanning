import { randomUUID } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";

import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { planCheckinPreview } from "@/features/import/checkin-preview";
import { readWorkbookRows } from "@/features/import/xlsx-reader";
import { packageWorkbook, rowXml, textCell } from "@/features/reporting/xlsx";

/**
 * ADM-02, mot ekte database. Enhetstestene dekker planleggeren med utlevert
 * data og en mocket klient; her kjøres HELE runden — regneark inn,
 * forhåndsvisning mot faktiske profiler, `commit_checkin_import` som innlogget
 * administrator, og forhåndsvisning på nytt.
 *
 * To ting bevises som ingen enhetstest kan bevise:
 *  1. Idempotens: samme fil to ganger gir null endringer andre gang.
 *  2. En rad med ugyldig fødselsår avvises som RAD — de øvrige radene
 *     importeres, og hele transaksjonen ruller ikke tilbake på et
 *     check-constraint-brudd.
 */

const courseRunId = "b1010000-0000-0000-0000-000000000001";
/** Excel-datoserienummer: typisk feilcelle, og utenfor profiles_birth_year_range. */
const excelSerialYear = "31048";

function loadLocalEnvironment(): void {
  if (!existsSync(".env.local")) return;

  for (const line of readFileSync(".env.local", "utf8").split(/\r?\n/)) {
    const separator = line.indexOf("=");

    if (separator > 0 && !line.startsWith("#")) {
      process.env[line.slice(0, separator)] ??= line.slice(separator + 1);
    }
  }
}

function requiredEnvironment(name: string): string {
  const value = process.env[name];
  if (!value)
    throw new Error(`Missing integration environment variable: ${name}`);
  return value;
}

function assertNoError(error: { message: string } | null): void {
  if (error) throw new Error(error.message);
}

function checkinFile(rows: readonly (readonly string[])[]): Uint8Array {
  const sheet = [
    ["Fornavn", "Etternavn", "E-post", "Klubb", "Fødselsår"],
    ...rows,
  ];
  const worksheetXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>${sheet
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

describe.sequential("ADM-02: Checkin-import mot ekte database", () => {
  let adminClient: SupabaseClient;
  let administratorClient: SupabaseClient;
  let file: Uint8Array;
  let emails: readonly string[];

  beforeAll(async () => {
    loadLocalEnvironment();
    adminClient = createClient(
      requiredEnvironment("NEXT_PUBLIC_SUPABASE_URL"),
      requiredEnvironment("SUPABASE_SECRET_KEY"),
      { auth: { autoRefreshToken: false, persistSession: false } },
    );

    administratorClient = createClient(
      requiredEnvironment("NEXT_PUBLIC_SUPABASE_URL"),
      requiredEnvironment("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY"),
      {
        auth: {
          autoRefreshToken: false,
          persistSession: false,
          storageKey: `checkin-import-${randomUUID()}`,
        },
      },
    );
    assertNoError(
      (
        await administratorClient.auth.signInWithPassword({
          email: "admin.demo@nivaa.invalid",
          password: requiredEnvironment("E2E_DEMO_PASSWORD"),
        })
      ).error,
    );

    // Unik kjøring per testkjøring, så testen ikke er avhengig av at databasen
    // ble resatt rett før — den skal kunne kjøres to ganger på rad.
    const run = randomUUID().slice(0, 8);
    emails = [
      `import.en.${run}@checkin.invalid`,
      `import.to.${run}@checkin.invalid`,
      `import.tre.${run}@checkin.invalid`,
    ];
    file = checkinFile([
      ["Anna", "Import", emails[0], "Oslo GK", "1991"],
      // Raden med ugyldig fødselsår: skal avvises som RAD, ikke velte importen.
      ["Bjørn", "Import", emails[1], "Losby GK", excelSerialYear],
      ["Cecilie", "Import", emails[2], "Fana GK", "1993"],
    ]);
  });

  // Testen skriver ekte rader i demo-databasen. Uten opprydding ville
  // deltakerantallet på kurset drive for hver kjøring, og andre tester som
  // teller deltakere ville begynt å feile av grunner de ikke eier.
  afterAll(async () => {
    const profiles = await adminClient
      .from("profiles")
      .select("id")
      .in("normalized_email", emails);
    const ids = (profiles.data ?? []).map((row) => row.id);
    if (ids.length === 0) return;

    await adminClient.from("enrollments").delete().in("profile_id", ids);
    await adminClient.from("profiles").delete().in("id", ids);
  });

  it("importerer gyldige rader, ignorerer ugyldig fødselsår, og er idempotent", async () => {
    const sheet = readWorkbookRows(file);

    const first = await planCheckinPreview(adminClient, courseRunId, sheet);
    expect(first.counts).toMatchObject({ ny: 3, oppdater: 0, uendret: 0 });
    // Fødselsåret er forkastet av planleggeren, men synlig for administratoren.
    const flaggedRow = first.rows.find(
      (row) => row.person?.email === emails[1],
    );
    expect(flaggedRow?.person?.birthYear).toBeNull();
    expect(flaggedRow?.reason).toMatch(/Fødselsår «31048» er ugyldig/);

    const payload = first.rows
      .filter(
        (row) =>
          row.person && (row.status === "ny" || row.status === "oppdater"),
      )
      .map((row) => ({
        status: row.status,
        displayName: row.person!.displayName,
        email: row.person!.email,
        clubName: row.person!.clubName,
        birthYear: row.person!.birthYear,
      }));

    const committed = await administratorClient.rpc("commit_checkin_import", {
      target_course_run_id: courseRunId,
      rows: payload,
    });
    assertNoError(committed.error);
    // Ingen rullback: alle tre landet, også raden med forkastet fødselsår.
    expect(committed.data).toMatchObject({ created: 3, enrolled: 3 });

    const stored = await adminClient
      .from("profiles")
      .select("normalized_email,birth_year")
      .in("normalized_email", emails);
    assertNoError(stored.error);
    expect(stored.data).toHaveLength(3);
    expect(
      stored.data?.find((row) => row.normalized_email === emails[1])
        ?.birth_year,
    ).toBeNull();

    // Andre kjøring av SAMME fil: forhåndsvisningen skal ikke love noe.
    const second = await planCheckinPreview(adminClient, courseRunId, sheet);
    expect(second.counts).toMatchObject({
      ny: 0,
      oppdater: 0,
      uendret: 3,
      avvist: 0,
    });

    // …og lagringen skriver heller ingenting hvis den kjøres likevel.
    const rerun = await administratorClient.rpc("commit_checkin_import", {
      target_course_run_id: courseRunId,
      rows: payload,
    });
    assertNoError(rerun.error);
    expect(rerun.data).toMatchObject({ created: 0, updated: 0, enrolled: 0 });
  });
});
