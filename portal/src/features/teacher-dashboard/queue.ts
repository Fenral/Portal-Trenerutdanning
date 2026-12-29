export type SessionEnd = Readonly<{
  id: string;
  title: string;
  endsAt: string;
}>;

/**
 * Siste avholdte samling der oppmøte ikke er ført for alle deltakere.
 * «Avholdt» betyr at samlingen er slutt — en pågående samling skal ikke maste.
 */
export function findSessionMissingAttendance(
  sessions: readonly SessionEnd[],
  recordedCountBySession: ReadonlyMap<string, number>,
  participantCount: number,
  now: Date,
): SessionEnd | null {
  const held = sessions
    .filter((session) => new Date(session.endsAt).getTime() < now.getTime())
    .sort(
      (left, right) =>
        new Date(right.endsAt).getTime() - new Date(left.endsAt).getTime(),
    );

  for (const session of held) {
    if ((recordedCountBySession.get(session.id) ?? 0) < participantCount) {
      return session;
    }
  }

  return null;
}
