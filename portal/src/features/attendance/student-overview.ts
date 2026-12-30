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
import { ATTENDANCE_REQUIREMENT_RATIO } from "./percentage";

export type StudentAttendanceSession = Readonly<{
  sessionId: string;
  title: string;
  dateLabel: string;
  cell: MatrixCell;
  absenceNote: string | null;
  /** Samlingen er over etter datoen. */
  ended: boolean;
}>;

export type StudentAttendanceOverview = Readonly<{
  sessions: readonly StudentAttendanceSession[];
  /** Alle obligatoriske samlinger i kurset; det porten avgjøres på. */
  total: MatrixRowTotal;
  /** Bare samlingene som er ferdige etter datoen, uansett føring. */
  held: MatrixRowTotal;
}>;

type SessionInput = Readonly<{
  id: string;
  title: string;
  dateLabel: string;
  endsAt: string | null;
}>;

type RecordInput = Readonly<{
  sessionId: string;
  plannedMinutes: number;
  presentMinutes: number;
  absenceNote: string | null;
}>;

/**
 * Studentens ord for en samling kurslæreren ikke har ført ennå. «Ikke ført»
 * er lærerens arbeidsord; for studenten leste det som fravær. Tallet teller
 * heller ikke som 0 %: prosenten regnes bare over registrerte samlinger.
 */
export const ATTENDANCE_NOT_RECORDED = "Ikke registrert ennå";

/** Samme grense som «Gjennomført» i samlingslista. */
function hasEnded(endsAt: string | null, now: Date): boolean {
  return endsAt !== null && new Date(endsAt).getTime() <= now.getTime();
}

export function buildStudentAttendance(
  sessions: readonly SessionInput[],
  records: readonly RecordInput[],
  now: Date,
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
        cell: record
          ? matrixCell(record)
          : { ...matrixCell(undefined), label: ATTENDANCE_NOT_RECORDED },
        absenceNote: record?.absenceNote ?? null,
        ended: hasEnded(session.endsAt, now),
      };
    }),
    total: matrixRowTotal(ordered),
    held: matrixRowTotal(
      ordered.filter((_, index) => hasEnded(sessions[index].endsAt, now)),
    ),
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

export type StudentAttendanceSummary = Readonly<{
  /** Null når ingen avholdt samling er registrert: «–», aldri 0 %. */
  percentage: number | null;
  /** Hva prosenten er regnet av, f.eks. «Etter 4 av 6 samlinger». */
  basis: string;
  /** Null før første samling; da er det ingenting å vurdere. */
  status: Readonly<{ label: string; tone: StatusTone }> | null;
}>;

/**
 * Oppmøtet så langt: prosenten regnes av samlingene som er ført, den samme
 * som på Læringsløp og hos kurslæreren. Før brukte denne bare samlingene som
 * var over etter datoen, og viste gammel prosent mens en samling pågikk.
 * En avholdt samling kurslæreren ikke har ført, trekker ikke ned, men nevnes.
 * Når alle samlinger er ført, er det porten på hele kurset som gjelder.
 */
export function studentAttendanceSummary({
  held,
  total,
}: Pick<
  StudentAttendanceOverview,
  "held" | "total"
>): StudentAttendanceSummary {
  if (total.complete) {
    return {
      percentage: total.percentage,
      basis: `Alle ${total.sessionCount} samlinger er registrert`,
      status: total.meetsRequirement
        ? { label: "Kravet er oppfylt", tone: "success" }
        : { label: "Under kravet på 80 %", tone: "error" },
    };
  }
  if (!total.recorded) {
    return held.sessionCount === 0
      ? {
          percentage: null,
          basis: "Ingen samlinger har vært ennå",
          status: null,
        }
      : {
          percentage: null,
          basis: `Etter ${held.sessionCount} av ${total.sessionCount} samlinger`,
          status: { label: ATTENDANCE_NOT_RECORDED, tone: "neutral" },
        };
  }

  const basis = `Etter ${total.recordedCount} av ${total.sessionCount} samlinger`;
  const missing = Math.max(0, held.sessionCount - held.recordedCount);
  return {
    percentage: total.percentage,
    basis: missing ? `${basis}, ${missing} ikke registrert ennå` : basis,
    status:
      total.percentage >= ATTENDANCE_REQUIREMENT_RATIO * 100
        ? { label: "Over kravet så langt", tone: "success" }
        : { label: "Under kravet så langt", tone: "warning" },
  };
}
