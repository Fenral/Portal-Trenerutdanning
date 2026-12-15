/**
 * Celletilstander for lærerens oppmøtematrise. Fravær vises i hele timer
 * per samling; prosent finnes kun på totalsummen der 80 %-kravet lever.
 */

import { absenceHoursFromMinutes } from "./hours";
import {
  calculateAttendance,
  meetsAttendanceRequirement,
  type AttendanceRecord,
} from "./percentage";

export type MatrixCell = Readonly<{
  state: "unrecorded" | "present" | "partial" | "absent";
  symbol: string;
  label: string;
}>;

export function matrixCell(record: AttendanceRecord | undefined): MatrixCell {
  if (!record) return { state: "unrecorded", symbol: "—", label: "Ikke ført" };
  if (record.presentMinutes >= record.plannedMinutes) {
    return { state: "present", symbol: "✓", label: "Til stede" };
  }
  if (record.presentMinutes === 0) {
    return { state: "absent", symbol: "✕", label: "Fraværende" };
  }

  return {
    state: "partial",
    symbol: "△",
    label: `${absenceHoursFromMinutes(record.plannedMinutes, record.presentMinutes)} t fravær`,
  };
}

export type MatrixRowTotal = Readonly<{
  recorded: boolean;
  complete: boolean;
  recordedCount: number;
  sessionCount: number;
  percentage: number;
  meetsRequirement: boolean;
}>;

export function matrixRowTotal(
  records: ReadonlyArray<AttendanceRecord | undefined>,
): MatrixRowTotal {
  const recorded = records.filter(
    (record): record is AttendanceRecord => record !== undefined,
  );
  const totals = calculateAttendance(recorded);
  const complete = records.length > 0 && recorded.length === records.length;

  return {
    recorded: recorded.length > 0,
    complete,
    recordedCount: recorded.length,
    sessionCount: records.length,
    percentage: totals.displayPercentage,
    // Den delte porten, ikke en kopi: alle samlinger ført + råforhold >= 0,8.
    meetsRequirement: meetsAttendanceRequirement({
      rawRatio: totals.rawRatio,
      recordedSessionCount: recorded.length,
      requiredSessionCount: records.length,
    }),
  };
}
