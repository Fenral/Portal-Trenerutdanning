import { SelectField, TextareaField } from "@/components/ui/Field";
import { notFound } from "next/navigation";

import { ContactLinks } from "@/components/ui/ContactLinks";
import { ThreadList } from "@/components/ui/MessageThread";
import threadStyles from "@/components/ui/MessageThread.module.css";
import { loadStudentIdentity } from "@/features/content/student-data";
import {
  loadStudentMessageRecipients,
  loadStudentThreads,
  type StudentMessageRecipient,
} from "@/features/messaging/data";
import { loadCourseTeachers } from "@/features/learning/session-people";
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
  const contacts = await Promise.all(
    [
      ...new Map(
        recipients.map((recipient) => [
          recipient.courseRunId,
          recipient.courseTitle,
        ]),
      ),
    ].map(async ([courseRunId, courseTitle]) => ({
      courseRunId,
      courseTitle,
      teachers: await loadCourseTeachers(client, courseRunId),
    })),
  );

  return (
    <main className={styles.page} id="main-content" tabIndex={-1}>
      <header className={styles.header}>
        <h1>Meldinger</h1>
      </header>

      <section aria-label="Meldingstråder">
        {view.threads.length === 0 ? (
          <div className={threadStyles.empty}>
            <p>Ingen meldinger ennå</p>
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
            Ny melding
          </h2>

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
                <SelectField
                  label={<>Kurslærer{suffix}</>}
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
                </SelectField>
                <TextareaField
                  label={<>Melding{suffix}</>}
                  maxLength={4000}
                  name="body"
                  required
                  rows={4}
                />
                <div className={threadStyles.composerFooter}>
                  <button
                    className="ds-button"
                    data-variant={many ? "secondary" : "primary"}
                    type="submit"
                  >
                    Send
                    {many ? (
                      <span className="nivaa-sr-only">{suffix}</span>
                    ) : null}
                  </button>
                </div>
              </form>
            );
          })}
        </section>
      ) : null}

      {contacts.map(({ courseRunId, courseTitle, teachers }) =>
        teachers.length ? (
          <section
            aria-labelledby={`teachers-${courseRunId}`}
            key={courseRunId}
          >
            <h2
              className={styles.newThreadTitle}
              id={`teachers-${courseRunId}`}
            >
              {contacts.length > 1
                ? `Kurslærere på ${courseTitle}`
                : "Kurslærere"}
            </h2>
            <ul className={styles.teachers}>
              {teachers.map((teacher) => (
                <li key={teacher.id}>
                  <ContactLinks
                    email={teacher.email}
                    name={teacher.name}
                    phone={teacher.phone}
                  />
                </li>
              ))}
            </ul>
          </section>
        ) : null,
      )}
    </main>
  );
}
