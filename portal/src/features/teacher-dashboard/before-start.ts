import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * Kurset har ikke startet ennå: kurslærerens Hjem viser en nedtelling og hva
 * som bør være klart før første samling (Sivert 20.12.2026: demoen skal vise
 * både før studiestart og midt i studiet).
 */
export type TeacherBeforeStart = Readonly<{
  daysUntil: number;
  /** «søndag 14. februar 2027». */
  dateLabel: string;
  participants: number;
  sessions: number;
  announcements: number;
}>;

const DAY_MS = 24 * 60 * 60 * 1000;

const START_DATE_FORMAT = new Intl.DateTimeFormat("nb-NO", {
  weekday: "long",
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});

/** Hele dager fra i dag (norsk tid) til kursets startdato. */
export function daysUntilStart(startsOn: string, now: Date): number {
  const today = new Intl.DateTimeFormat("sv-SE", {
    timeZone: "Europe/Oslo",
  }).format(now);
  return Math.round(
    (Date.parse(`${startsOn}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) /
      DAY_MS,
  );
}

export async function loadTeacherBeforeStart(
  client: SupabaseClient,
  run: Readonly<{ id: string; startsOn: string }> | null,
  now: Date = new Date(),
): Promise<TeacherBeforeStart | null> {
  if (!run) return null;
  const daysUntil = daysUntilStart(run.startsOn, now);
  if (daysUntil <= 0) return null;

  const [participants, sessions, announcements] = await Promise.all([
    client
      .from("enrollments")
      .select("id", { count: "exact", head: true })
      .eq("course_run_id", run.id)
      .eq("status", "active"),
    client
      .from("course_sessions")
      .select("id", { count: "exact", head: true })
      .eq("course_run_id", run.id),
    client
      .from("course_announcements")
      .select("id", { count: "exact", head: true })
      .eq("course_run_id", run.id),
  ]);
  for (const result of [participants, sessions, announcements]) {
    if (result.error) {
      throw new Error(`TEACHER_BEFORE_START_FAILED:${result.error.message}`);
    }
  }

  return {
    daysUntil,
    dateLabel: START_DATE_FORMAT.format(new Date(`${run.startsOn}T12:00:00Z`)),
    participants: participants.count ?? 0,
    sessions: sessions.count ?? 0,
    announcements: announcements.count ?? 0,
  };
}

/** Kurset er avsluttet: hvor mange som fullførte og fikk diplom. */
export type TeacherAfterEnd = Readonly<{
  /** «søndag 22. mars 2026». */
  endedLabel: string;
  participants: number;
  completed: number;
  certificates: number;
}>;

export async function loadTeacherAfterEnd(
  client: SupabaseClient,
  run: Readonly<{ id: string; endsOn: string }> | null,
  now: Date = new Date(),
): Promise<TeacherAfterEnd | null> {
  if (!run) return null;
  if (daysUntilStart(run.endsOn, now) >= 0) return null;

  const [participants, completed, certificates] = await Promise.all([
    client
      .from("enrollments")
      .select("id", { count: "exact", head: true })
      .eq("course_run_id", run.id)
      .in("status", ["active", "completed"]),
    client
      .from("enrollments")
      .select("id", { count: "exact", head: true })
      .eq("course_run_id", run.id)
      .eq("status", "completed"),
    client
      .from("certificates")
      .select("id", { count: "exact", head: true })
      .eq("course_run_id", run.id),
  ]);
  for (const result of [participants, completed, certificates]) {
    if (result.error) {
      throw new Error(`TEACHER_AFTER_END_FAILED:${result.error.message}`);
    }
  }

  return {
    endedLabel: START_DATE_FORMAT.format(new Date(`${run.endsOn}T12:00:00Z`)),
    participants: participants.count ?? 0,
    completed: completed.count ?? 0,
    certificates: certificates.count ?? 0,
  };
}
