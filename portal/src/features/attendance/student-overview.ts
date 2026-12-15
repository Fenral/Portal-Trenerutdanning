/**
 * Studentens egen oppmøteoversikt (STU-04). Bruker nøyaktig samme celler og
 * totalport som lærerens matrise, slik at studenten og læreren aldri kan se
 * ulikt svar på det samme kravet.
 *
 * Porten er databasens: `private.try_complete_enrollment` krever at ALLE
 * obligatoriske samlinger er ført OG at råforholdet er >= 0.8 — ikke at den
 * avrundede prosenten er >= 80.
 */

import type { StatusTone } from "@/components/ui/Status";

import {
  matrixCell,
  matrixRowTotal,
  type MatrixCell,
  type MatrixRowTotal,
} from "./matrix";

export type StudentAttendanceSession = Readonly<{
  sessionId: string;
  title: string;
  dateLabel: string;
  cell: MatrixCell;
  absenceNote: string | null;
}>;

export type StudentAttendanceOverview = Readonly<{
  sessions: readonly StudentAttendanceSession[];
  total: MatrixRowTotal;
}>;

type SessionInput = Readonly<{
  id: string;
  title: string;
  dateLabel: string;
}>;

type RecordInput = Readonly<{
  sessionId: string;
  plannedMinutes: number;
  presentMinutes: number;
  absenceNote: string | null;
}>;

export function buildStudentAttendance(
  sessions: readonly SessionInput[],
  records: readonly RecordInput[],
): StudentAttendanceOverview {
  const recordBySession = new Map(
    records.map((record) => [record.sessionId, record]),
  );
  const ordered = sessions.map((session) => recordBySession.get(session.id));

  return {
    sessions: sessions.map((session, index) => {
      const record = ordered[index];
      return {
        sessionId: session.id,
        title: session.title,
        dateLabel: session.dateLabel,
        cell: matrixCell(record),
        absenceNote: record?.absenceNote ?? null,
      };
    }),
    total: matrixRowTotal(ordered),
  };
}

/** Tone per celletilstand; teksten i `MatrixCell.label` bærer betydningen. */
export const ATTENDANCE_CELL_TONE: Readonly<
  Record<MatrixCell["state"], StatusTone>
> = {
  unrecorded: "neutral",
  present: "success",
  partial: "warning",
  absent: "error",
};

/** Tekst + tone for 80 %-kravet; farge er aldri eneste bærer av statusen. */
export function attendanceRequirementStatus(
  total: MatrixRowTotal,
): Readonly<{ label: string; tone: StatusTone }> {
  if (!total.recorded) {
    return { label: "Ingen samlinger er ført ennå", tone: "neutral" };
  }
  if (!total.complete) {
    return {
      label: `${total.recordedCount} av ${total.sessionCount} samlinger er ført`,
      tone: "info",
    };
  }
  return total.meetsRequirement
    ? { label: "Kravet er oppfylt", tone: "success" }
    : { label: "Under kravet på 80 %", tone: "error" };
}
