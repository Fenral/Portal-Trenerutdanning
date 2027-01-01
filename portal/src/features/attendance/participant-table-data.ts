import type { SupabaseClient } from "@supabase/supabase-js";

import type { TeacherParticipantListItem } from "@/features/attendance/teacher-data";
import {
  loadExamOverview,
  type ExamCell,
} from "@/features/exams/teacher-exams";
import { isPensumType } from "@/features/learning/pensum";

/** Tallene i deltakertabellen som ikke ligger i selve deltakerlista. */
export type ParticipantFigures = Readonly<{
  /** Obligatorisk pensum som er fullført, i prosent; null uten pensum. */
  pensumPercentage: number | null;
  /** Obligatorisk pensum i antall, slik deltakeren ser det. */
  pensum: Readonly<{ done: number; total: number }>;
  practice: Readonly<{
    loggedMinutes: number;
    requiredMinutes: number;
    /** Praksisen er godkjent. */
    approved: boolean;
  }> | null;
  exams: ReadonlyArray<ExamCell & Readonly<{ title: string }>>;
}>;

export const NO_FIGURES: ParticipantFigures = {
  pensumPercentage: null,
  pensum: { done: 0, total: 0 },
  practice: null,
  exams: [],
};

// Supabase gir høyst 1000 rader per svar; et kull kan ha flere økter enn det.
const PAGE = 1000;

function assertNoQueryError(error: { message: string } | null): void {
  if (error) throw new Error(`PARTICIPANT_TABLE_FAILED:${error.message}`);
}

async function loadPracticeMinutes(
  client: SupabaseClient,
  enrollmentIds: readonly string[],
  activityIds: readonly string[],
): Promise<Map<string, number>> {
  const minutes = new Map<string, number>();
  if (activityIds.length === 0) return minutes;
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await client
      .from("practice_entries")
      .select("enrollment_id,minutes")
      .in("enrollment_id", enrollmentIds)
      .in("activity_id", activityIds)
      .order("id")
      .range(from, from + PAGE - 1);
    assertNoQueryError(error);
    for (const row of data ?? []) {
      const id = row.enrollment_id as string;
      minutes.set(id, (minutes.get(id) ?? 0) + (row.minutes as number));
    }
    if ((data ?? []).length < PAGE) return minutes;
  }
}

/** Obligatorisk pensum i antall: samme telling som på deltakerens sider. */
export function pensumCount(
  participant: TeacherParticipantListItem,
  typeById: ReadonlyMap<string, string>,
): Readonly<{ done: number; total: number }> {
  const pensum = participant.modules
    .flatMap((learningModule) => learningModule.activities)
    .filter(
      (activity) =>
        activity.required && isPensumType(typeById.get(activity.id) ?? ""),
    );
  return {
    done: pensum.filter((activity) => activity.completed).length,
    total: pensum.length,
  };
}

/** Andelen av obligatorisk pensum som er fullført. */
export function pensumPercentage(
  participant: TeacherParticipantListItem,
  typeById: ReadonlyMap<string, string>,
): number | null {
  const { done, total } = pensumCount(participant, typeById);
  return total === 0 ? null : Math.round((done / total) * 100);
}

export async function loadParticipantFigures(
  client: SupabaseClient,
  courseRunId: string | null,
  participants: readonly TeacherParticipantListItem[],
): Promise<Readonly<Record<string, ParticipantFigures>>> {
  if (participants.length === 0) return {};
  const activityIds = [
    ...new Set(
      participants.flatMap((participant) =>
        participant.modules.flatMap((learningModule) =>
          learningModule.activities.map((activity) => activity.id),
        ),
      ),
    ),
  ];

  const [activities, definitions, overview] = await Promise.all([
    client.from("activities").select("id,activity_type").in("id", activityIds),
    client
      .from("practice_definitions")
      .select("activity_id,required_minutes")
      .in("activity_id", activityIds),
    courseRunId ? loadExamOverview(client, courseRunId) : null,
  ]);
  assertNoQueryError(activities.error);
  assertNoQueryError(definitions.error);

  const typeById = new Map(
    (activities.data ?? []).map((row) => [
      row.id as string,
      row.activity_type as string,
    ]),
  );
  const requiredById = new Map(
    (definitions.data ?? []).map((row) => [
      row.activity_id as string,
      row.required_minutes as number,
    ]),
  );
  const minutes = await loadPracticeMinutes(
    client,
    participants.map((participant) => participant.enrollmentId),
    [...requiredById.keys()],
  );
  const titleById = new Map(
    overview?.exams.map((exam) => [exam.id, exam.title]),
  );
  const examsById = new Map(
    overview?.rows.map((row) => [row.enrollmentId, row.exams]),
  );

  return Object.fromEntries(
    participants.map((participant) => {
      const practiceActivities = participant.modules
        .flatMap((learningModule) => learningModule.activities)
        .filter((item) => requiredById.has(item.id));
      const requiredMinutes = practiceActivities.reduce(
        (sum, item) => sum + (requiredById.get(item.id) ?? 0),
        0,
      );
      return [
        participant.enrollmentId,
        {
          pensumPercentage: pensumPercentage(participant, typeById),
          pensum: pensumCount(participant, typeById),
          practice:
            requiredMinutes > 0
              ? {
                  loggedMinutes: minutes.get(participant.enrollmentId) ?? 0,
                  requiredMinutes,
                  approved: practiceActivities.every((item) => item.completed),
                }
              : null,
          exams: (examsById.get(participant.enrollmentId) ?? []).map(
            (cell) => ({
              ...cell,
              title: titleById.get(cell.activityId) ?? "Eksamen",
            }),
          ),
        },
      ];
    }),
  );
}
