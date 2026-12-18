import type { SupabaseClient } from "@supabase/supabase-js";

import type { Announcement } from "./announcements";

type AnnouncementRow = Readonly<{
  id: string;
  course_run_id: string;
  author_name: string;
  title: string;
  body: string;
  link_url: string | null;
  pinned: boolean;
  visible_until: string | null;
  created_at: string;
}>;

function toAnnouncement(row: AnnouncementRow): Announcement {
  return {
    id: row.id,
    courseRunId: row.course_run_id,
    authorName: row.author_name,
    title: row.title,
    body: row.body,
    linkUrl: row.link_url,
    pinned: row.pinned,
    visibleUntil: row.visible_until,
    createdAt: row.created_at,
  };
}

/**
 * Alle beskjedene på kursets tavle, nyeste først. RLS slipper bare gjennom
 * deltakere, kurslærerne på kurset og administrator.
 */
export async function loadCourseAnnouncements(
  client: SupabaseClient,
  courseRunId: string,
): Promise<readonly Announcement[]> {
  const { data, error } = await client
    .from("course_announcements")
    .select(
      "id,course_run_id,author_name,title,body,link_url,pinned,visible_until,created_at",
    )
    .eq("course_run_id", courseRunId)
    .order("created_at", { ascending: false });
  if (error) throw new Error(`ANNOUNCEMENTS_QUERY_FAILED:${error.message}`);
  return ((data ?? []) as AnnouncementRow[]).map(toAnnouncement);
}
