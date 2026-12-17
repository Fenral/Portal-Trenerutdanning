import {
  meetsAttendanceRequirement,
  type AttendanceGateInput,
} from "@/features/attendance/percentage";

export type CompletionGate =
  "progress" | "attendance" | "practice" | "university";

export type CompletionAdminTask = "invoice_youth_drive_difference";

export type CompletionInput = Readonly<{
  level: 1 | 2 | 3;
  progress: number;
  /**
   * Oppmøtet som PORT, ikke som prosenttall. Et rått tall her var nettopp
   * feilen fullføringsrapporten hadde: prosenten 96 ble sendt som 0,96 og
   * sammenlignet med 80, så ingen ble noen gang fullført. Objektet tvinger
   * kalleren til å oppgi råforholdet og samlingstellingene DB-porten krever.
   */
  attendance: AttendanceGateInput;
  practiceApproved: boolean;
  universityCompleted: boolean | null;
  youthDriveSelected?: boolean;
  youthDriveAttended?: boolean;
}>;

export type CompletionEvaluation = Readonly<{
  complete: boolean;
  missing: CompletionGate[];
  adminTasks: CompletionAdminTask[];
}>;

/**
 * Fullføringsporten slik `private.course_completion_evaluation` definerer den.
 * Oppmøtedelen er delegert til `meetsAttendanceRequirement`, så denne filen
 * ikke blir enda en kopi av 80 %-regelen.
 */
export function evaluateCompletion(
  input: CompletionInput,
): CompletionEvaluation {
  const missing: CompletionGate[] = [];
  const adminTasks: CompletionAdminTask[] = [];

  if (input.progress < 100) missing.push("progress");
  if (!meetsAttendanceRequirement(input.attendance)) missing.push("attendance");
  if (!input.practiceApproved) missing.push("practice");
  if (input.level >= 2 && input.universityCompleted !== true) {
    missing.push("university");
  }

  if (input.youthDriveSelected && input.youthDriveAttended === false) {
    adminTasks.push("invoice_youth_drive_difference");
  }

  return { complete: missing.length === 0, missing, adminTasks };
}
