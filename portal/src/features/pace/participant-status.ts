import type { SupabaseClient } from "@supabase/supabase-js";

import type { StatusTone } from "@/components/ui/Status";
import { loadTeacherParticipants } from "@/features/attendance/teacher-data";
import type { StudentLearningPathView } from "@/features/learning/student-learning-data";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

import type { FollowUpLevel, FollowUpSignal } from "./follow-up";
import { loadFollowUpByEnrollment } from "./teacher-follow-up-data";

/**
 * Deltakerens egen status (mål 1, 30.12.2026): samme signal som kurslæreren
 * ser i deltakerlista, regnet ut av samme funksjon på samme tall. Før brukte
 * Hjem en eldre regel, og en deltaker kunne lese «Må følges opp» mens
 * kurslæreren så «I rute».
 *
 * Nivået er det samme for begge. Ordet er deltakerens: «Må følges opp» er en
 * beskjed til kurslæreren, så deltakeren leser «Bak planen».
 */
export type ParticipantStatus = Readonly<{
  level: FollowUpLevel;
  label: string;
  tone: StatusTone;
}>;

const LABEL: Readonly<Record<FollowUpLevel, string>> = {
  ok: "I rute",
  watch: "Litt bak",
  followUp: "Bak planen",
};

export function participantStatus(signal: FollowUpSignal): ParticipantStatus {
  return { level: signal.level, label: LABEL[signal.level], tone: signal.tone };
}

/**
 * Signalet sammenligner med resten av kullet, og deltakeren kan ikke lese de
 * andres tall. Derfor brukes tjenesteklienten, men bare for kurset og
 * påmeldingen deltakerens egen spørring alt har gitt oss i `learningPath`.
 * Ingenting om andre deltakere sendes videre.
 */
export async function loadParticipantStatus(
  learningPath: StudentLearningPathView,
  options: Readonly<{ client?: SupabaseClient; now?: Date }> = {},
): Promise<ParticipantStatus | null> {
  const client = options.client ?? createSupabaseAdminClient();
  const participants = await loadTeacherParticipants(
    client,
    learningPath.courseRunId,
  );
  const signals = await loadFollowUpByEnrollment(
    client,
    participants,
    options.now,
  );
  const signal = signals[learningPath.enrollmentId];
  return signal ? participantStatus(signal) : null;
}
