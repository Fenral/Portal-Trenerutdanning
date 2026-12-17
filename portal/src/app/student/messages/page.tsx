import { notFound } from "next/navigation";

import { ThreadList } from "@/components/ui/MessageThread";
import threadStyles from "@/components/ui/MessageThread.module.css";
import { loadStudentIdentity } from "@/features/content/student-data";
import {
  loadStudentMessageRecipients,
  loadStudentThreads,
  type StudentMessageRecipient,
} from "@/features/messaging/data";
import { createSupabaseServerClient } from "@/lib/supabase/server";

import { sendStudentMessageAction } from "./actions";
import styles from "./messages.module.css";
import { pageTitle } from "@/lib/brand";

export const metadata = {
  title: pageTitle("Meldinger"),
};

export const dynamic = "force-dynamic";

type RecipientGroup = Readonly<{
  enrollmentId: string;
  courseTitle: string;
  teachers: readonly StudentMessageRecipient[];
}>;

function groupByEnrollment(
  recipients: readonly StudentMessageRecipient[],
): readonly RecipientGroup[] {
  const groups = new Map<string, StudentMessageRecipient[]>();
  for (const recipient of recipients) {
    const current = groups.get(recipient.enrollmentId);
    if (current) current.push(recipient);
    else groups.set(recipient.enrollmentId, [recipient]);
  }

  return [...groups.entries()].map(([enrollmentId, teachers]) => ({
    enrollmentId,
    courseTitle: teachers[0].courseTitle,
    teachers,
  }));
}

export default async function StudentMessagesPage() {
  const client = await createSupabaseServerClient();
  const identity = await loadStudentIdentity(client);
  if (!identity.profileId) notFound();

  const [view, recipients] = await Promise.all([
    loadStudentThreads(client, identity.profileId),
    loadStudentMessageRecipients(client),
  ]);
  const recipientGroups = groupByEnrollment(recipients);

  return (
    <main className={styles.page} id="main-content" tabIndex={-1}>
      <header className={styles.header}>
        <span className={styles.eyebrow}>{identity.courseTitle}</span>
        <h1>Meldinger</h1>
        {/* STU-05: e-postutsendelse er ikke i drift, så flaten lover den
            ikke. Nye meldinger varsles der de faktisk vises — startsiden. */}
        <p>
          Samtaler mellom deg og kurslærerne dine. Nye meldinger vises som
          varsel på startsiden din.
        </p>
      </header>

      <section aria-label="Meldingstråder">
        {view.threads.length === 0 ? (
          <div className={threadStyles.empty}>
            <h2>Ingen meldinger ennå</h2>
            <p>
              Her finner du samtalene dine med kurslærerne. Du kan starte den
              første selv i skjemaet under.
            </p>
          </div>
        ) : (
          <ThreadList
            hrefFor={(item) =>
              `/student/messages/${item.thread.enrollmentId}/${item.thread.counterpartProfileId}`
            }
            items={view.threads}
            viewerProfileId={view.viewerProfileId}
          />
        )}
      </section>

      {recipientGroups.length ? (
        <section aria-labelledby="new-thread-title" id="ny-samtale">
          <h2 className={styles.newThreadTitle} id="new-thread-title">
            Start en ny samtale
          </h2>
          <p className={styles.newThreadIntro}>
            Meldingen går bare til kurslæreren du velger.
          </p>

          {recipientGroups.map((group) => {
            // Med flere kurs finnes skjemaet flere ganger. Uten kursnavnet i
            // HVERT kontrollnavn hører en skjermleserbruker «Melding,
            // skrivefelt» og «Send melding, knapp» to ganger, uten noe som
            // skiller kullene — og kan sende til feil kurslærer.
            const many = recipientGroups.length > 1;
            const suffix = many ? ` — ${group.courseTitle}` : "";

            return (
              <form
                action={sendStudentMessageAction}
                aria-label={
                  many
                    ? `Ny samtale i ${group.courseTitle}`
                    : "Ny samtale med kurslærer"
                }
                className={threadStyles.composer}
                key={group.enrollmentId}
              >
                <input
                  name="enrollmentId"
                  type="hidden"
                  value={group.enrollmentId}
                />
                {many ? (
                  <p className={styles.newThreadIntro}>
                    <strong>{group.courseTitle}</strong>
                  </p>
                ) : null}
                <label>
                  <span>Kurslærer{suffix}</span>
                  <select
                    className={styles.recipientSelect}
                    defaultValue=""
                    name="teacherProfileId"
                    required
                  >
                    <option disabled value="">
                      Velg kurslærer
                    </option>
                    {group.teachers.map((teacher) => (
                      <option key={teacher.profileId} value={teacher.profileId}>
                        {teacher.displayName}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  <span>Melding{suffix}</span>
                  <textarea maxLength={4000} name="body" required rows={4} />
                </label>
                <div className={threadStyles.composerFooter}>
                  <small>Kurslæreren ser meldingen i innboksen sin.</small>
                  <button
                    className="nivaa-button nivaa-button--primary"
                    type="submit"
                  >
                    Send melding{suffix}
                  </button>
                </div>
              </form>
            );
          })}
        </section>
      ) : null}
    </main>
  );
}
