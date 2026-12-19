import { requireTeacherCourseScope } from "@/features/access/teacher-course";
import { loadTeacherParticipants } from "@/features/attendance/teacher-data";
import { loadFollowUpByEnrollment } from "@/features/pace/teacher-follow-up-data";
import { createSupabaseServerClient } from "@/lib/supabase/server";

import { ParticipantList } from "./participant-list";
import { countLabel } from "@/lib/plural";

import styles from "./participants.module.css";

export const dynamic = "force-dynamic";

export default async function TeacherParticipantsPage({
  searchParams,
}: Readonly<{
  searchParams: Promise<Record<string, string | undefined>>;
}>) {
  const client = await createSupabaseServerClient();
  const query = await searchParams;
  const access = await requireTeacherCourseScope(
    client,
    "/teacher/participants",
    query,
  );
  const runId = access.run?.id ?? null;
  const krav = query.krav;
  const participants = await loadTeacherParticipants(client, runId);
  const followUpByEnrollment = await loadFollowUpByEnrollment(
    client,
    participants,
  );

  return (
    <main className={styles.page} id="main-content" tabIndex={-1}>
      <header className={styles.hero}>
        <div>
          <p className={styles.eyebrow}>Deltakerprogresjon</p>
          <h1>Deltakere</h1>
          <p>Åpne en deltaker for å følge progresjon og føre oppmøte.</p>
        </div>
        <strong>
          {countLabel(participants.length, "deltaker", "deltakere")}
        </strong>
      </header>

      <ParticipantList
        courseRunId={runId}
        kravId={krav ?? null}
        followUpByEnrollment={followUpByEnrollment}
        participants={participants}
      />
    </main>
  );
}
