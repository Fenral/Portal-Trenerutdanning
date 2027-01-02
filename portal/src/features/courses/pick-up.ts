import type { SupabaseClient } from "@supabase/supabase-js";

import { ATTENDANCE_REQUIREMENT_RATIO } from "@/features/attendance/percentage";

/**
 * Hent opp (Sivert 02.01.2027): den som sluttet eller ikke ble ferdig, kan
 * fullføre på et senere kurs på samme nivå, med progresjonen i behold i inntil
 * tre år. Reglene ligger i databasen (`pick_up_enrollment`); her blir svaret
 * til rader på siden.
 */
export type PickUpCandidate = Readonly<{
  enrollmentId: string;
  name: string;
  club: string | null;
  courseRunId: string;
  courseLabel: string;
  quit: boolean;
  /** «Oppmøte 60 %, pensum 8 av 11, praksis». */
  missing: string;
  /** Eksamen eller praksis der det tredje forsøket ikke ble godkjent. */
  failed: readonly string[];
  /** Siste frist på det gamle kurset, når deltakeren fortsatt kan levere der. */
  openUntil: string | null;
  /** Hvorfor deltakeren ikke kan hentes opp, eller null. */
  blocked: string | null;
}>;

export type UnfinishedRow = Readonly<{
  enrollment_id: string;
  name: string;
  club: string | null;
  course_run_id: string;
  course_title: string;
  course_year: number;
  ends_on: string;
  quit: boolean;
  attendance_met: boolean;
  attendance_recorded: boolean;
  attendance_percentage: number;
  pensum_done: number;
  pensum_total: number;
  practice_met: boolean;
  missing_exams: readonly string[];
  failed_exams: readonly string[];
  open_until: string | null;
  expired: boolean;
  other_course: string | null;
}>;

export const EXPIRED_REASON = "Kurset var ferdig for mer enn tre år siden";

/** Samme svar som på kurssiden: «Ikke ført» er noe annet enn 0 %. */
function attendanceText(row: UnfinishedRow): string | null {
  if (row.attendance_met) return null;
  if (!row.attendance_recorded) return "oppmøte ikke ført";
  return row.attendance_percentage >= ATTENDANCE_REQUIREMENT_RATIO * 100
    ? `oppmøte ${row.attendance_percentage} % (ikke ferdig ført)`
    : `oppmøte ${row.attendance_percentage} %`;
}

export function missingText(row: UnfinishedRow): string {
  const missing = [
    attendanceText(row),
    row.pensum_done < row.pensum_total
      ? `pensum ${row.pensum_done} av ${row.pensum_total}`
      : null,
    row.practice_met ? null : "praksis",
    ...row.missing_exams,
  ]
    .filter((part) => part !== null)
    .join(", ");
  return missing.charAt(0).toLocaleUpperCase("nb-NO") + missing.slice(1);
}

export function toCandidate(row: UnfinishedRow): PickUpCandidate {
  return {
    enrollmentId: row.enrollment_id,
    name: row.name,
    club: row.club,
    courseRunId: row.course_run_id,
    courseLabel: row.course_title.includes(String(row.course_year))
      ? row.course_title
      : `${row.course_title} ${row.course_year}`,
    quit: row.quit,
    missing: missingText(row),
    failed: row.failed_exams,
    openUntil: row.quit ? null : row.open_until,
    blocked: row.expired
      ? EXPIRED_REASON
      : row.other_course
        ? `Er alt på ${row.other_course}`
        : null,
  };
}

export async function loadPickUpCandidates(
  client: SupabaseClient,
  courseRunId: string,
): Promise<readonly PickUpCandidate[]> {
  const { data, error } = await client.rpc("list_unfinished_enrollments", {
    target_course_run_id: courseRunId,
  });
  if (error) throw new Error(`PICK_UP_LIST_FAILED:${error.message}`);
  return ((data ?? []) as UnfinishedRow[]).map(toCandidate);
}

const REASONS: Readonly<Record<string, string>> = {
  ENROLLMENT_MOVE_ALREADY_THERE: "har alt begynt på dette kurset",
  ENROLLMENT_MOVE_EXPIRED: "var ferdig med kurset for mer enn tre år siden",
  ENROLLMENT_MOVE_PATH_MISSING: "kan ikke hentes opp før kurset har læringsløp",
  ENROLLMENT_ALREADY_ACTIVE: "er alt på et annet kurs",
};

export function pickUpFailure(message: string): string {
  return REASONS[message] ?? "kunne ikke hentes opp. Prøv igjen";
}
