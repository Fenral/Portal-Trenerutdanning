import { ATTENDANCE_REQUIREMENT_RATIO } from "@/features/attendance/percentage";

const ATTENDANCE_MINIMUM = Math.round(ATTENDANCE_REQUIREMENT_RATIO * 100);

/** «minst 80 %». */
export const ATTENDANCE_MINIMUM_TEXT = `minst ${ATTENDANCE_MINIMUM} %`;

/** Oppmøtet mot kravet, også før noe er ført. */
export function attendanceProgress(percentage: number | null): string {
  const minimum = `minst ${ATTENDANCE_MINIMUM} %`;
  return percentage === null
    ? `Krav ${minimum}`
    : `${percentage} %, ${minimum}`;
}
