import type { SupabaseClient } from "@supabase/supabase-js";

import { parseAttestorInput, type AttestorInput } from "./attestors";

export type PracticeAttestor = Readonly<{
  id: string;
  practiceEntryId: string;
  fullName: string;
  mobile: string;
  email: string;
}>;

type AttestorRow = Readonly<{
  id: string;
  practice_entry_id: string;
  full_name: string;
  mobile: string;
  email: string;
}>;

/**
 * Attestanter for et sett praksisøkter, gruppert per økt. RLS avgjør hvem som
 * får se hva: studenten sine egne, kurslærer/kursleder på kursgjennomføringen,
 * og administrator.
 */
export async function loadAttestorsByEntry(
  client: SupabaseClient,
  practiceEntryIds: readonly string[],
): Promise<ReadonlyMap<string, readonly PracticeAttestor[]>> {
  if (practiceEntryIds.length === 0) return new Map();

  const { data, error } = await client
    .from("practice_attestors")
    .select("id,practice_entry_id,full_name,mobile,email")
    .in("practice_entry_id", [...practiceEntryIds])
    .order("created_at");

  if (error) throw new Error(`PRACTICE_ATTESTORS_LOAD_FAILED:${error.message}`);

  const byEntry = new Map<string, PracticeAttestor[]>();
  for (const row of (data ?? []) as AttestorRow[]) {
    const list = byEntry.get(row.practice_entry_id) ?? [];
    list.push({
      id: row.id,
      practiceEntryId: row.practice_entry_id,
      fullName: row.full_name,
      mobile: row.mobile,
      email: row.email,
    });
    byEntry.set(row.practice_entry_id, list);
  }

  return byEntry;
}

export type AddAttestorInput = AttestorInput &
  Readonly<{
    practiceEntryId: string;
    enrollmentId: string;
    courseRunId: string;
  }>;

export type AddAttestorResult =
  | Readonly<{ ok: true }>
  | Readonly<{
      ok: false;
      field: keyof AttestorInput | "form";
      message: string;
    }>;

/**
 * Validerer i appen for å gi en forklarende feilmelding, men databasen har de
 * samme reglene som constraints — appen er ikke eneste vern.
 */
export async function addAttestor(
  client: SupabaseClient,
  input: AddAttestorInput,
): Promise<AddAttestorResult> {
  const parsed = parseAttestorInput({
    fullName: input.fullName,
    mobile: input.mobile,
    email: input.email,
  });

  if (!parsed.ok) {
    const field = (["fullName", "mobile", "email"] as const).find(
      (name) => parsed.errors[name],
    );
    return {
      ok: false,
      field: field ?? "form",
      message: field
        ? (parsed.errors[field] as string)
        : "Skjemaet er ugyldig.",
    };
  }

  const { error } = await client.from("practice_attestors").insert({
    practice_entry_id: input.practiceEntryId,
    enrollment_id: input.enrollmentId,
    course_run_id: input.courseRunId,
    full_name: parsed.value.fullName,
    mobile: parsed.value.mobile,
    email: parsed.value.email,
    // created_by settes av databasen (private.current_profile_id()).
  });

  if (error) {
    if (error.code === "23505") {
      return {
        ok: false,
        field: "email",
        message: "Denne attestanten er allerede ført på økta.",
      };
    }
    return {
      ok: false,
      field: "form",
      message: "Vi fikk ikke lagret attestanten. Prøv igjen.",
    };
  }

  return { ok: true };
}

export async function removeAttestor(
  client: SupabaseClient,
  attestorId: string,
): Promise<void> {
  const { error } = await client
    .from("practice_attestors")
    .delete()
    .eq("id", attestorId);

  if (error) {
    throw new Error(`PRACTICE_ATTESTOR_DELETE_FAILED:${error.message}`);
  }
}
