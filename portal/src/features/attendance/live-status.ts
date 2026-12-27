/** Oppmøtet føres på slutten av samlingen, noen ganger på kvelden. */
const LIVE_AFTER_MS = 6 * 60 * 60 * 1000;

export type AttendanceSnapshot = Readonly<{
  /** Endres når noe i deltakerens oppmøte endres. */
  version: string;
  /** En samling pågår eller er nettopp ferdig: spør ofte. */
  live: boolean;
}>;

export function attendanceSnapshot(
  records: readonly Readonly<{
    session_id: string;
    present_minutes: number;
    updated_at: string;
  }>[],
  sessions: readonly Readonly<{ starts_at: string; ends_at: string }>[],
  now: Date,
): AttendanceSnapshot {
  return {
    version: records
      .map(
        (row) => `${row.session_id}:${row.present_minutes}:${row.updated_at}`,
      )
      .join("|"),
    live: sessions.some(
      (session) =>
        Date.parse(session.starts_at) <= now.getTime() &&
        now.getTime() <= Date.parse(session.ends_at) + LIVE_AFTER_MS,
    ),
  };
}
