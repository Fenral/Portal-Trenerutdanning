import { notFound } from "next/navigation";

import threadStyles from "@/components/ui/MessageThread.module.css";
import { ThreadList } from "@/components/ui/MessageThread";
import { requireTeacherCourseScope } from "@/features/access/teacher-course";
import { loadTeacherInbox } from "@/features/messaging/data";
import { createSupabaseServerClient } from "@/lib/supabase/server";

import styles from "../teacher.module.css";
import { pageTitle } from "@/lib/brand";

export const metadata = {
  title: pageTitle("Meldinger fra deltakere"),
};

export const dynamic = "force-dynamic";

export default async function TeacherInboxPage({
  searchParams,
}: Readonly<{
  searchParams: Promise<Record<string, string | undefined>>;
}>) {
  const client = await createSupabaseServerClient();
  const access = await requireTeacherCourseScope(
    client,
    "/teacher/inbox",
    await searchParams,
  );
  const inbox = await loadTeacherInbox(client, access.run?.id);
  if (!inbox) notFound();

  return (
    <main className={styles.page} id="main-content" tabIndex={-1}>
      <h1 className={styles.title}>Meldinger</h1>

      <section aria-label="Meldingstråder">
        {inbox.threads.length === 0 ? (
          <div className={threadStyles.empty}>
            <p>Ingen meldinger ennå.</p>
          </div>
        ) : (
          <ThreadList
            hrefFor={(item) => `/teacher/inbox/${item.thread.enrollmentId}`}
            items={inbox.threads}
            viewerProfileId={inbox.viewerProfileId}
          />
        )}
      </section>
    </main>
  );
}
