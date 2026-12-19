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

  const unreadTotal = inbox.threads.reduce(
    (sum, item) => sum + item.thread.unreadCount,
    0,
  );

  return (
    <main className={styles.page} id="main-content" tabIndex={-1}>
      <header className={styles.detailHero}>
        <div>
          <p className={styles.eyebrow}>{inbox.courseTitle}</p>
          <h1>Meldinger</h1>
          <p>
            Meldinger mellom deg og deltakerne dine. Start en ny samtale fra
            deltakerens profil.
          </p>
        </div>
        <div className={styles.queueCount}>
          <strong>{unreadTotal}</strong>
          <span>
            {unreadTotal === 1 ? "ulest melding" : "uleste meldinger"}
          </span>
        </div>
      </header>

      <section aria-label="Meldingstråder">
        {inbox.threads.length === 0 ? (
          <div className={threadStyles.empty}>
            <h2>Ingen samtaler ennå</h2>
            <p>
              Åpne en deltakerprofil og velg «Send melding» for å starte den
              første samtalen.
            </p>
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
