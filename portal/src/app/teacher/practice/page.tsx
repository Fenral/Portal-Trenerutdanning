import Link from "next/link";

import { requireTeacherCourseScope } from "@/features/access/teacher-course";
import {
  loadPracticeRequirementQueue,
  loadPracticeRoster,
} from "@/features/practice/plan-data";
import { PracticeRoster } from "@/features/practice/PracticeRoster";
import { loadTeacherPracticeQueue } from "@/features/practice/teacher-data";
import { createSupabaseServerClient } from "@/lib/supabase/server";

import styles from "../teacher.module.css";
import { ChevronIcon } from "@/features/learning/icons";

import { pageTitle } from "@/lib/brand";

export const metadata = {
  title: pageTitle("Praksis"),
};

export const dynamic = "force-dynamic";

function formatDuration(minutes: number): string {
  const hours = Math.floor(minutes / 60);
  const remainder = minutes % 60;
  return remainder === 0 ? `${hours} t` : `${hours} t ${remainder} min`;
}

function Row({
  detail,
  href,
  name,
}: Readonly<{ detail: string; href: string; name: string }>) {
  return (
    <li>
      <Link href={href}>
        <strong>{name}</strong>
        <span className={styles.assignment}>{detail}</span>
        <span />
        <ChevronIcon className={styles.arrow} />
      </Link>
    </li>
  );
}

function SubmissionRow({
  item,
}: Readonly<{
  item: Awaited<ReturnType<typeof loadTeacherPracticeQueue>>[number];
}>) {
  return (
    <Row
      detail={`Hele praksisen · ${formatDuration(item.totalMinutes)}`}
      href={`/teacher/practice/${item.submissionId}`}
      name={item.studentName}
    />
  );
}

export default async function TeacherPracticeQueuePage({
  searchParams,
}: Readonly<{
  searchParams: Promise<Record<string, string | undefined>>;
}>) {
  const client = await createSupabaseServerClient();
  const access = await requireTeacherCourseScope(
    client,
    "/teacher/practice",
    await searchParams,
  );
  const [practiceQueue, requirementQueue] = await Promise.all([
    loadTeacherPracticeQueue(client),
    loadPracticeRequirementQueue(client),
  ]);
  const roster = access.run
    ? await loadPracticeRoster(client, access.run.id)
    : [];
  // LÆR-02 gjelder begge sider: telleren skal telle det læreren faktisk kan
  // gjøre noe med. Rader som venter på studenten hører ikke hjemme i tallet.
  const awaitingTeacher = practiceQueue.filter(
    (item) => item.status === "submitted",
  );
  // «Venter på studenten» betyr det samme her som på /teacher: kun rader der
  // ballen faktisk ligger hos studenten. En godkjent innsending venter ikke på
  // noen — den er ferdig, og hører i historikken.
  const awaitingStudent = practiceQueue.filter(
    (item) => item.status === "revision_required",
  );
  const settled = practiceQueue.filter((item) =>
    item.status.startsWith("approved"),
  );

  const nothing =
    requirementQueue.length + practiceQueue.length + roster.length === 0;

  return (
    <main className={styles.page} id="main-content" tabIndex={-1}>
      <h1 className={styles.title}>Praksis</h1>

      {nothing ? <p className={styles.allDone}>Ingen praksis ennå.</p> : null}

      {/* Arbeidskrav godkjennes hvert for seg og gir hake i deltakerens
          pensum; hele praksisen kommer til slutt. Begge venter på læreren. */}
      {requirementQueue.length + awaitingTeacher.length > 0 ? (
        <section className={styles.queue} aria-labelledby="krav-tittel">
          <h2 className={styles.queueTitle} id="krav-tittel">
            Til godkjenning{" "}
            <span>{requirementQueue.length + awaitingTeacher.length}</span>
          </h2>
          <ol>
            {requirementQueue.map((item) => (
              <Row
                detail={item.requirementTitle}
                href={`/teacher/practice/krav/${item.enrollmentId}/${item.activityId}#krav-${item.requirementId}`}
                key={`${item.enrollmentId}-${item.requirementId}`}
                name={item.studentName}
              />
            ))}
            {awaitingTeacher.map((item) => (
              <SubmissionRow item={item} key={item.submissionId} />
            ))}
          </ol>
        </section>
      ) : null}

      {roster.length > 0 ? (
        <section className={styles.queue} aria-labelledby="deltakere-tittel">
          <h2 className="nivaa-sr-only" id="deltakere-tittel">
            Deltakere
          </h2>
          <PracticeRoster items={roster} />
        </section>
      ) : null}

      {awaitingStudent.length > 0 ? (
        <section className={styles.queue} aria-labelledby="practice-waiting">
          <h2 className={styles.queueTitle} id="practice-waiting">
            Venter på studenten <span>{awaitingStudent.length}</span>
          </h2>
          <ol>
            {awaitingStudent.map((item) => (
              <SubmissionRow item={item} key={item.submissionId} />
            ))}
          </ol>
        </section>
      ) : null}

      {/* Godkjente innsendinger forsvinner ikke; de flyttes hit, slik at
          læreren fortsatt kan slå opp en sak uten at den forurenser køen. */}
      {settled.length > 0 ? (
        <section className={styles.queue} aria-labelledby="practice-settled">
          <h2 className={styles.queueTitle} id="practice-settled">
            Ferdig <span>{settled.length}</span>
          </h2>
          <ol>
            {settled.map((item) => (
              <SubmissionRow item={item} key={item.submissionId} />
            ))}
          </ol>
        </section>
      ) : null}
    </main>
  );
}
