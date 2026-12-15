import type { SupabaseClient } from "@supabase/supabase-js";

import type { Pace } from "@/features/courses/pace";
import { loadPaceByEnrollment } from "@/features/courses/pace/teacher-pace-data";
import type { StudentLearningPathView } from "@/features/learning/student-learning-data";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

/**
 * STU-06: studentens egen status mot den anbefalte planen.
 *
 * Terskler, interpolering og «levert, venter på læreren»-unntaket kommer fra
 * den delte `loadPaceByEnrollment` — samme regel som lærerens deltakerliste,
 * ingen kopi her.
 *
 * Klienten: `pace_plans`/`pace_milestones` er revokert for `authenticated`
 * (kun kursstab og administrator har select), så studentens egen klient kan
 * ikke lese sin egen plan. Vi bruker derfor tjenesteklienten, men kun for den
 * `courseRunId`/`enrollmentId` studentens EGEN RLS-scopede spørring allerede
 * har gitt oss i `learningPath` — ingen id fra URL eller inndata.
 */
export async function loadStudentPace(
  learningPath: StudentLearningPathView,
  options: Readonly<{ client?: SupabaseClient; now?: Date }> = {},
): Promise<Pace | null> {
  const client = options.client ?? createSupabaseAdminClient();
  const pace = await loadPaceByEnrollment(
    client,
    [
      {
        enrollmentId: learningPath.enrollmentId,
        courseRunId: learningPath.courseRunId,
        progressPercentage: learningPath.percentage,
        modules: learningPath.modules,
      },
    ],
    options.now,
  );

  return pace[learningPath.enrollmentId] ?? null;
}
