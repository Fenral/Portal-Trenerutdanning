import type { TeacherAssignmentQueueItem } from "@/features/assessment/assignments/teacher-data";

/**
 * «Til vurdering» betyr at ballen ligger hos læreren. En innlevering i
 * revision_required venter på studenten, og å telle den i lærerens kø gjør
 * køtallet til et tall ingen kan jobbe seg ned til null (LÆR-02).
 */
export function splitAssignmentQueue(
  items: readonly TeacherAssignmentQueueItem[],
): Readonly<{
  awaitingTeacher: readonly TeacherAssignmentQueueItem[];
  awaitingStudent: readonly TeacherAssignmentQueueItem[];
}> {
  const awaitingTeacher: TeacherAssignmentQueueItem[] = [];
  const awaitingStudent: TeacherAssignmentQueueItem[] = [];

  for (const item of items) {
    (item.status === "submitted" ? awaitingTeacher : awaitingStudent).push(
      item,
    );
  }

  return { awaitingTeacher, awaitingStudent };
}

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
