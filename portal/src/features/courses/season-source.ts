import type { SupabaseClient } from "@supabase/supabase-js";

import type { CourseLevel, SeasonSource } from "./season";
import { sessionContactOf } from "./session-contact";

const osloParts = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Europe/Oslo",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

/** «2026-05-22T07:00:00Z» → { date: "2026-05-22", time: "09:00" } i Oslo-tid. */
export function osloDateAndTime(
  value: string,
): Readonly<{ date: string; time: string }> {
  const parts = Object.fromEntries(
    osloParts
      .formatToParts(new Date(value))
      .map((part) => [part.type, part.value]),
  );
  return {
    date: `${parts.year}-${parts.month}-${parts.day}`,
    time: `${parts.hour}:${parts.minute}`,
  };
}

function levelOf(code: unknown): CourseLevel | null {
  return code === "T1" || code === "T2" || code === "T3" ? code : null;
}

/** Kurset som skal dupliseres som neste sesong, eller null. */
export async function loadSeasonSource(
  adminClient: SupabaseClient,
  courseRunId: string,
): Promise<SeasonSource | null> {
  const [course, sessions, teachers] = await Promise.all([
    adminClient
      .from("course_runs")
      .select("id,title,location_name,starts_on,ends_on,course_templates(code)")
      .eq("id", courseRunId)
      .maybeSingle(),
    adminClient
      .from("course_sessions")
      .select(
        "id,title,starts_at,ends_at,location_text,session_type,is_required,planned_minutes,course_session_contacts(contact)",
      )
      .eq("course_run_id", courseRunId)
      .order("sort_order"),
    adminClient
      .from("role_assignments")
      .select("profile_id")
      .eq("course_run_id", courseRunId)
      .in("role", ["course_lead", "course_teacher"])
      .is("revoked_at", null),
  ]);
  if (course.error || !course.data || sessions.error || teachers.error) {
    return null;
  }

  const template = course.data.course_templates as
    { code: string } | { code: string }[] | null;
  const level = levelOf(
    Array.isArray(template) ? template[0]?.code : template?.code,
  );
  if (!level) return null;

  return {
    templateCode: level,
    title: course.data.title as string,
    locationName: (course.data.location_name as string | null) ?? null,
    startsOn: course.data.starts_on as string,
    endsOn: course.data.ends_on as string,
    teacherIds: [
      ...new Set(
        (teachers.data ?? []).map(
          (row) => (row as { profile_id: string }).profile_id,
        ),
      ),
    ],
    sessions: (sessions.data ?? []).map((row) => {
      const start = osloDateAndTime(row.starts_at as string);
      const end = osloDateAndTime(row.ends_at as string);
      return {
        id: row.id as string,
        title: row.title as string,
        startsOn: start.date,
        startsAt: start.time,
        endsOn: end.date,
        endsAt: end.time,
        location: (row.location_text as string | null) ?? null,
        contact: sessionContactOf(row.course_session_contacts),
        type: row.session_type === "youth_drive" ? "youth_drive" : "regular",
        required: Boolean(row.is_required),
        hours: row.planned_minutes ? Number(row.planned_minutes) / 60 : null,
      };
    }),
  };
}
