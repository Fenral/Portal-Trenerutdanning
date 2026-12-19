import type { SupabaseClient } from "@supabase/supabase-js";

import { checkArrangement, type ArrangementCheck } from "./arrangement";

const GUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Sjekker arrangements-ID mot databasen. Finnes ikke kolonnen ennå
 * (migreringen er ikke kjørt), godtas importen som før, uten lagring.
 */
export async function checkArrangementInDatabase(
  adminClient: SupabaseClient,
  input: Readonly<{
    arrangementId: string | null;
    courseRunId: string | null;
    courseTitle: string;
  }>,
): Promise<ArrangementCheck> {
  if (!input.arrangementId) return { ok: true, store: false };
  // Verdiene går inn i et PostgREST-filter: bare sifre og GUID slipper inn.
  if (
    !/^\d{1,12}$/.test(input.arrangementId) ||
    (input.courseRunId !== null && !GUID.test(input.courseRunId))
  ) {
    return { ok: false, message: "Ugyldig arrangements-ID." };
  }

  const owners = await adminClient
    .from("course_runs")
    .select("id,title,arrangement_id")
    .or(
      input.courseRunId
        ? `arrangement_id.eq.${input.arrangementId},id.eq.${input.courseRunId}`
        : `arrangement_id.eq.${input.arrangementId}`,
    );
  if (owners.error) return { ok: true, store: false };

  const rows = (owners.data ?? []) as {
    id: string;
    title: string;
    arrangement_id: string | null;
  }[];
  const course = rows.find((row) => row.id === input.courseRunId) ?? null;
  const other =
    rows.find(
      (row) =>
        row.id !== input.courseRunId &&
        row.arrangement_id === input.arrangementId,
    ) ?? null;

  return checkArrangement({
    fileArrangementId: input.arrangementId,
    courseArrangementId: course?.arrangement_id ?? null,
    courseTitle: input.courseTitle,
    otherCourseTitle: other?.title ?? null,
  });
}
