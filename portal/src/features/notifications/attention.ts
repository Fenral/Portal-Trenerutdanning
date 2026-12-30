import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * Sakene administrator må se, ut over dem oversikten alt viser: mentor som
 * ikke svarer, deltakere som aldri har logget inn, kurs uten kurslærer og
 * oppmøte under kravet. Reglene ligger i databasen (list_admin_attention).
 */
export type AttentionKind =
  "mentor_silent" | "never_signed_in" | "no_teacher" | "low_attendance";

export type AttentionItem = Readonly<{
  kind: AttentionKind;
  courseRunId: string;
  courseTitle: string;
  enrollmentId: string | null;
  participantName: string | null;
  count: number;
}>;

const KINDS: ReadonlySet<string> = new Set([
  "mentor_silent",
  "never_signed_in",
  "no_teacher",
  "low_attendance",
]);

export async function loadAdminAttention(
  client: SupabaseClient,
): Promise<readonly AttentionItem[]> {
  const { data, error } = await client.rpc("list_admin_attention");
  if (error) throw new Error(`ADMIN_ATTENTION_FAILED:${error.message}`);
  return ((data ?? []) as Readonly<Record<string, string | number | null>>[])
    .filter((row) => KINDS.has(String(row.kind)))
    .map((row) => ({
      kind: row.kind as AttentionKind,
      courseRunId: String(row.course_run_id),
      courseTitle: String(row.course_title),
      enrollmentId: row.enrollment_id ? String(row.enrollment_id) : null,
      participantName: row.participant_name
        ? String(row.participant_name)
        : null,
      count: Number(row.item_count),
    }))
    .sort(
      (left, right) =>
        left.kind.localeCompare(right.kind) ||
        left.courseTitle.localeCompare(right.courseTitle, "nb-NO") ||
        (left.participantName ?? "").localeCompare(
          right.participantName ?? "",
          "nb-NO",
        ),
    );
}

/** Teksten på raden og hvor den fører. Tallet vises bare når det sier noe. */
export function attentionRow(item: AttentionItem): Readonly<{
  label: string;
  href: string;
  count: number | null;
}> {
  const course = `/admin/courses/${item.courseRunId}`;
  switch (item.kind) {
    case "mentor_silent":
      return {
        label: `Kontaktperson svarer ikke, ${item.participantName ?? item.courseTitle}`,
        href: `${course}/praksis/${item.enrollmentId}`,
        count: null,
      };
    case "never_signed_in":
      return {
        label: `Aldri logget inn, ${item.courseTitle}`,
        href: course,
        count: item.count,
      };
    case "no_teacher":
      return {
        label: `Mangler kurslærer, ${item.courseTitle}`,
        href: course,
        count: null,
      };
    case "low_attendance":
      return {
        label: `Oppmøte under 80 %, ${item.courseTitle}`,
        href: course,
        count: item.count,
      };
  }
}
