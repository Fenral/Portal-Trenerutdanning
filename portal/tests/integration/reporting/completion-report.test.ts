import { existsSync, readFileSync } from "node:fs";

import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import {
  buildReport,
  type ReportTable,
} from "@/features/reporting/report-builders";

/**
 * Fullføringsrapporten mot ekte database.
 *
 * Rapporten hadde tre avvik fra `private.course_completion_evaluation`, og
 * ingen av dem kunne fanges av en enhetstest på byggeren alene:
 *
 *  1. Oppmøtet ble sendt inn som `prosent / 100`, altså 0,96 for 96 %, mot en
 *     port som sammenligner med 80. INGEN kunne dermed noen gang bli fullført.
 *  2. Oppmøteprosenten summerte ALLE `attendance_records`, også ungdomsdrive og
 *     valgfrie samlinger, som DB-porten og studentflaten ser bort fra.
 *  3. Praksisporten leste siste rad i `practice_submissions`, mens DB-en
 *     krever aktiv fullføring av de obligatoriske praksisaktivitetene. En
 *     deltaker DB-en allerede hadde utstedt diplom til ble meldt «Nei».
 */

const t3CourseRunId = "b1030000-0000-0000-0000-000000000001";
const fanaCourseRunId = "b1010000-0000-0000-0000-000000000005";
/** Kari Ferdig — `completed` med sertifikat i seed. */
const finishedProfileId = "c0000000-0000-0000-0000-000000000016";
/** Marius Kvale — eneste deltaker på Fana GK, som har en ungdomsdrive-samling. */
const mariusProfileId = "c0000000-0000-0000-0000-000000000015";
const teacherProfileId = "c0000000-0000-0000-0000-000000000002";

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

function rowFor(
  table: ReportTable,
  name: string,
): readonly (string | number)[] {
  const row = table.rows.find((candidate) => candidate[0] === name);
  if (!row) throw new Error(`Ingen rad for ${name}`);
  return row;
}

function cell(
  table: ReportTable,
  name: string,
  column: string,
): string | number {
  const index = table.columns.indexOf(column);
  if (index < 0) throw new Error(`Ingen kolonne «${column}»`);
  return rowFor(table, name)[index];
}

describe.sequential("completion report mirrors the database gate", () => {
  let adminClient: SupabaseClient;
  let mariusEnrollmentId: string;
  const insertedAttendanceIds: string[] = [];

  beforeAll(async () => {
    loadLocalEnvironment();
    adminClient = createClient(
      requiredEnvironment("NEXT_PUBLIC_SUPABASE_URL"),
      requiredEnvironment("SUPABASE_SECRET_KEY"),
      { auth: { autoRefreshToken: false, persistSession: false } },
    );

    const enrollment = await adminClient
      .from("enrollments")
      .select("id")
      .eq("course_run_id", fanaCourseRunId)
      .eq("profile_id", mariusProfileId)
      .single();
    assertNoError(enrollment.error);
    mariusEnrollmentId = enrollment.data!.id as string;

    // Fana GK har to obligatoriske `regular`-samlinger og én `youth_drive`.
    // Full tilstedeværelse på begge de obligatoriske, helt fravær på
    // ungdomsdriven: porten skal si 100 %, ikke 67 %.
    const sessions = await adminClient
      .from("course_sessions")
      .select("id,session_type")
      .eq("course_run_id", fanaCourseRunId);
    assertNoError(sessions.error);

    await adminClient
      .from("attendance_records")
      .delete()
      .eq("enrollment_id", mariusEnrollmentId);

    for (const session of sessions.data ?? []) {
      const inserted = await adminClient
        .from("attendance_records")
        .insert({
          enrollment_id: mariusEnrollmentId,
          course_run_id: fanaCourseRunId,
          session_id: session.id,
          planned_minutes: 420,
          present_minutes: session.session_type === "youth_drive" ? 0 : 420,
          reason: "Fikstur: ungdomsdrive skal ikke telle mot 80 %-kravet",
          recorded_by: teacherProfileId,
        })
        .select("id")
        .single();
      assertNoError(inserted.error);
      insertedAttendanceIds.push(inserted.data!.id as string);
    }
  });

  afterAll(async () => {
    if (!adminClient || insertedAttendanceIds.length === 0) return;
    await adminClient
      .from("attendance_records")
      .delete()
      .in("id", insertedAttendanceIds);
  });

  it("counts a fully qualified participant as completed", async () => {
    const table = await buildReport(adminClient, "completion", t3CourseRunId);
    const name = "Kari Ferdig";

    // Med `/100`-feilen var oppmøtet 1 (av 100) og porten «< 80» alltid sann.
    expect(cell(table, name, "Oppmøte (%)")).toBe(100);
    expect(cell(table, name, "Praksis godkjent")).toBe("Ja");
    expect(cell(table, name, "Fullført")).toBe("Ja");
    expect(cell(table, name, "Mangler")).toBe("Ingen");
    expect(table.summary[0]).toMatch(
      /^Antall fullført \(ekskl\. trukket\): [1-9]/,
    );
  });

  it("does not count optional or youth-drive sessions towards the 80 % gate", async () => {
    const attendance = await buildReport(
      adminClient,
      "attendance",
      fanaCourseRunId,
    );
    const name = "Marius Kvale";

    // Usortert sum over alle radene ville gitt 840/1260 = 67 %.
    expect(cell(attendance, name, "Oppmøte (%)")).toBe(100);
    expect(cell(attendance, name, "Krav oppfylt")).toBe("Ja");
    expect(cell(attendance, name, "Samlinger ført")).toBe("2 av 2");
  });

  it("refuses completion when a required session is not recorded at all", async () => {
    // Fjern føringen på den ene obligatoriske samlingen: ratioen er fortsatt
    // 100 %, men DB-porten krever at ALLE samlinger er ført.
    const [firstId] = insertedAttendanceIds;
    const removed = await adminClient
      .from("attendance_records")
      .select("*")
      .eq("id", firstId)
      .single();
    assertNoError(removed.error);
    await adminClient.from("attendance_records").delete().eq("id", firstId);

    const attendance = await buildReport(
      adminClient,
      "attendance",
      fanaCourseRunId,
    );
    expect(cell(attendance, "Marius Kvale", "Krav oppfylt")).toBe("Nei");

    const restored = await adminClient
      .from("attendance_records")
      .insert(removed.data!)
      .select("id")
      .single();
    assertNoError(restored.error);
  });
});
