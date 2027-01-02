import type { SupabaseClient } from "@supabase/supabase-js";

import type { SessionRecord } from "@/features/courses/session-changes";
import { sessionContactOf } from "@/features/courses/session-contact";

const COLUMNS =
  "id,title,starts_at,ends_at,location_text,session_type,is_required,planned_minutes,course_session_contacts(contact)";

type SessionRow = Readonly<{
  id: string;
  title: string;
  starts_at: string;
  ends_at: string;
  location_text: string | null;
  session_type: string;
  is_required: boolean;
  planned_minutes: number | null;
  course_session_contacts: unknown;
}>;

function toRecord(row: SessionRow): SessionRecord {
  return {
    id: row.id,
    title: row.title,
    startsAt: row.starts_at,
    endsAt: row.ends_at,
    location: row.location_text,
    contact: sessionContactOf(row.course_session_contacts),
    type: row.session_type === "youth_drive" ? "youth_drive" : "regular",
    required: row.is_required,
    hours: row.planned_minutes ? row.planned_minutes / 60 : null,
  };
}

export async function loadSessions(
  admin: SupabaseClient,
  courseRunId: string,
): Promise<SessionRecord[]> {
  const { data, error } = await admin
    .from("course_sessions")
    .select(COLUMNS)
    .eq("course_run_id", courseRunId)
    .order("starts_at");
  if (error) throw new Error(error.message);
  return (data ?? []).map(toRecord);
}

export async function loadSession(
  admin: SupabaseClient,
  courseRunId: string,
  sessionId: string,
): Promise<SessionRecord | null> {
  const { data, error } = await admin
    .from("course_sessions")
    .select(COLUMNS)
    .eq("course_run_id", courseRunId)
    .eq("id", sessionId)
    .maybeSingle();
  return error || !data ? null : toRecord(data);
}
