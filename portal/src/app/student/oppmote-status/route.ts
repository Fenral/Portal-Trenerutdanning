import { NextResponse } from "next/server";

import { attendanceSnapshot } from "@/features/attendance/live-status";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

/** Lite svar deltakerens sider spør om mens samlingen pågår. RLS: bare egne. */
export async function GET() {
  const client = await createSupabaseServerClient();
  const {
    data: { user },
  } = await client.auth.getUser();
  if (!user) return new NextResponse(null, { status: 401 });

  const now = new Date();
  const [records, sessions] = await Promise.all([
    client
      .from("attendance_records")
      .select("session_id,present_minutes,updated_at")
      .order("session_id"),
    client
      .from("course_sessions")
      .select("starts_at,ends_at")
      .lte("starts_at", now.toISOString()),
  ]);
  if (records.error || sessions.error) {
    return new NextResponse(null, { status: 503 });
  }
  return NextResponse.json(
    attendanceSnapshot(records.data ?? [], sessions.data ?? [], now),
    { headers: { "Cache-Control": "no-store" } },
  );
}
