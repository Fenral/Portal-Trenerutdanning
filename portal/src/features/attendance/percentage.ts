export const ATTENDANCE_REQUIREMENT_RATIO = 0.8;

/**
 * Tallet som VISES ved siden av vedtaket. Rundes NED, aldri opp: mot en
 * «minst 80 %»-grense ville 79,96 % blitt vist som «80 %» rett ved siden av
 * «Under kravet på 80 %», og studenten har ingen måte å forene de to på.
 */
export function attendanceDisplayPercentage(rawRatio: number): number {
  return Math.floor(rawRatio * 100);
}

export type AttendanceGateInput = Readonly<{
  rawRatio: number;
  /** Antall obligatoriske `regular`-samlinger som faktisk er ført. */
  recordedSessionCount: number;
  /** Antall obligatoriske `regular`-samlinger kullet har. */
  requiredSessionCount: number;
}>;

/**
 * Oppmøteporten — ÉN kopi for hele portalen.
 *
 * Speiler `private.course_completion_evaluation`
 * (20261013090000_completion.sql) nøyaktig: kravet er først oppfylt når kullet
 * HAR obligatoriske samlinger, ALLE er ført, og råforholdet er minst 0,8.
 * Sammenligningen skjer på råforholdet, aldri på et avrundet prosenttall.
 */
export function meetsAttendanceRequirement(
  input: AttendanceGateInput,
): boolean {
  return (
    input.requiredSessionCount > 0 &&
    input.recordedSessionCount === input.requiredSessionCount &&
    input.rawRatio >= ATTENDANCE_REQUIREMENT_RATIO
  );
}

export type AttendanceRecord = Readonly<{
  plannedMinutes: number;
  presentMinutes: number;
}>;

export type AttendanceTotals = Readonly<{
  plannedMinutes: number;
  presentMinutes: number;
  rawRatio: number;
  displayPercentage: number;
  /**
   * KUN ratio-halvdelen av porten. Heter bevisst ikke `meetsRequirement`:
   * kravet krever i tillegg at alle samlinger er ført, og en flate som leser
   * dette feltet alene har en ufullstendig kopi av porten.
   * Bruk `meetsAttendanceRequirement()`.
   */
  ratioMet: boolean;
}>;

export function calculateAttendance(
  records: readonly AttendanceRecord[],
): AttendanceTotals {
  const totals = records.reduce(
    (current, record) => {
      if (
        !Number.isInteger(record.plannedMinutes) ||
        !Number.isInteger(record.presentMinutes) ||
        record.plannedMinutes <= 0 ||
        record.presentMinutes < 0 ||
        record.presentMinutes > record.plannedMinutes
      ) {
        throw new Error("Ugyldig oppmøteregistrering");
      }

      return {
        plannedMinutes: current.plannedMinutes + record.plannedMinutes,
        presentMinutes: current.presentMinutes + record.presentMinutes,
      };
    },
    { plannedMinutes: 0, presentMinutes: 0 },
  );
  const rawRatio =
    totals.plannedMinutes === 0
      ? 0
      : totals.presentMinutes / totals.plannedMinutes;

  return {
    ...totals,
    rawRatio,
    displayPercentage: attendanceDisplayPercentage(rawRatio),
    ratioMet: rawRatio >= ATTENDANCE_REQUIREMENT_RATIO,
  };
}

export function validateAttendanceOverride(
  input: Readonly<{
    administratorId: string;
    reason: string;
  }>,
) {
  const administratorId = input.administratorId.trim();
  const reason = input.reason.trim();

  if (
    !/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(administratorId) ||
    reason.length < 2
  ) {
    throw new Error("Administrator og begrunnelse er påkrevd");
  }

  return { administratorId, reason } as const;
}
