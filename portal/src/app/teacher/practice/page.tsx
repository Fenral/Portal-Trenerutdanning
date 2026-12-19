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
import { Status } from "@/components/ui/Status";
import { pageTitle } from "@/lib/brand";

export const metadata = {
  title: pageTitle("Praksis til oppfølging"),
};

export const dynamic = "force-dynamic";

const dateFormatter = new Intl.DateTimeFormat("nb-NO", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "Europe/Oslo",
});

function practiceStatusLabel(status: string): string {
  if (status === "revision_required") return "Må utbedres";
  if (status === "approved_auto") return "Kan stikkprøves";
  if (status === "approved_manual") return "Godkjent";
  return "Venter på oppfølging";
}

function formatDuration(minutes: number): string {
  const hours = Math.floor(minutes / 60);
  const remainder = minutes % 60;
  return remainder === 0 ? `${hours} t` : `${hours} t ${remainder} min`;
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

  return (
    <main className={styles.page} id="main-content" tabIndex={-1}>
      <header className={styles.hero}>
        <div>
          <p className={styles.eyebrow}>Elektronisk timeliste</p>
          <h1>Praksis til oppfølging</h1>
          <p>
            Innsendte timelister fra deltakerne. Hver rad viser siste versjon og
            konkret status.
          </p>
        </div>
        <div className={styles.queueCount}>
          <strong>{awaitingTeacher.length}</strong>
          <span>
            {awaitingTeacher.length === 1
              ? "praksisinnsending venter på deg"
              : "praksisinnsendinger venter på deg"}
          </span>
        </div>
      </header>

      {/* Praksis i klubb (Trener 1 og 2): hvert arbeidskrav godkjennes for seg
          og gir hake i deltakerens pensum. */}
      <section className={styles.queue} aria-labelledby="krav-tittel">
        <h2 className={styles.queueTitle} id="krav-tittel">
          Arbeidskrav til godkjenning
        </h2>
        {requirementQueue.length === 0 ? (
          <p className={styles.queueNote}>
            Ingen arbeidskrav venter. Krav deltakerne sender inn vises her.
          </p>
        ) : (
          <ol>
            {requirementQueue.map((item, index) => (
              <li key={`${item.enrollmentId}-${item.requirementId}`}>
                <Link
                  href={`/teacher/practice/krav/${item.enrollmentId}/${item.activityId}#krav-${item.requirementId}`}
                >
                  <span className={styles.index} aria-hidden="true">
                    {String(index + 1).padStart(2, "0")}
                  </span>
                  <span className={styles.student}>
                    <strong>{item.studentName}</strong>
                    <small>{item.courseTitle}</small>
                  </span>
                  <span className={styles.assignment}>
                    <strong>{item.requirementTitle}</strong>
                    <small>Arbeidskrav i praksis i klubb</small>
                  </span>
                  <span className={styles.status}>
                    <Status tone="info">Venter på deg</Status>
                  </span>
                  <time dateTime={item.submittedAt}>
                    {dateFormatter.format(new Date(item.submittedAt))}
                  </time>
                  <span aria-hidden="true" className={styles.arrow}>
                    →
                  </span>
                </Link>
              </li>
            ))}
          </ol>
        )}
      </section>

      {roster.length > 0 ? (
        <section className={styles.queue} aria-labelledby="deltakere-tittel">
          <h2 className={styles.queueTitle} id="deltakere-tittel">
            Praksisrapporter · {access.run?.title}
          </h2>
          <p className={styles.queueNote}>
            Én rad per deltaker. Åpne rapporten for å se kravene, hele
            praksisloggen og vurdere det som er sendt inn.
          </p>
          <PracticeRoster items={roster} />
        </section>
      ) : null}

      <section className={styles.queue} aria-label="Praksis til oppfølging">
        {awaitingTeacher.length === 0 ? (
          <div className={styles.empty}>
            <h2>Ingen praksisinnsendinger ennå</h2>
            <p>Innsendte timelister vises her automatisk.</p>
          </div>
        ) : (
          <ol>
            {awaitingTeacher.map((item, index) => (
              <li key={item.submissionId}>
                <Link
                  aria-label={`Følg opp ${item.studentName}, ${item.clubName}, ${formatDuration(item.totalMinutes)}, versjon ${item.versionNumber} ${item.courseTitle}, ${practiceStatusLabel(item.status)}, ${dateFormatter.format(new Date(item.submittedAt))}`}
                  href={`/teacher/practice/${item.submissionId}`}
                >
                  <span className={styles.index} aria-hidden="true">
                    {String(index + 1).padStart(2, "0")}
                  </span>
                  <span className={styles.student}>
                    <strong>{item.studentName}</strong>
                    <small>{item.clubName}</small>
                  </span>
                  <span className={styles.assignment}>
                    <strong>{formatDuration(item.totalMinutes)}</strong>
                    <small>
                      Versjon {item.versionNumber} · {item.courseTitle}
                    </small>
                  </span>
                  <span className={styles.status}>
                    <Status
                      tone={
                        item.status === "revision_required"
                          ? "warning"
                          : item.status.startsWith("approved")
                            ? "success"
                            : "info"
                      }
                    >
                      {practiceStatusLabel(item.status)}
                    </Status>
                  </span>
                  <time dateTime={item.submittedAt}>
                    {dateFormatter.format(new Date(item.submittedAt))}
                  </time>
                  <span aria-hidden="true" className={styles.arrow}>
                    →
                  </span>
                </Link>
              </li>
            ))}
          </ol>
        )}
      </section>

      {awaitingStudent.length > 0 ? (
        <section className={styles.queue} aria-labelledby="practice-waiting">
          <h2 className={styles.queueTitle} id="practice-waiting">
            Venter på studenten
          </h2>
          <p className={styles.queueNote}>
            Disse er sendt tilbake for utbedring. Du trenger ikke gjøre noe før
            studenten leverer på nytt.
          </p>
          <ol>
            {awaitingStudent.map((item, index) => (
              <li key={item.submissionId}>
                <Link href={`/teacher/practice/${item.submissionId}`}>
                  <span className={styles.index} aria-hidden="true">
                    {String(index + 1).padStart(2, "0")}
                  </span>
                  <span className={styles.student}>
                    <strong>{item.studentName}</strong>
                    <small>{item.clubName}</small>
                  </span>
                  <span className={styles.assignment}>
                    <strong>{formatDuration(item.totalMinutes)}</strong>
                    <small>
                      Versjon {item.versionNumber} · {item.courseTitle}
                    </small>
                  </span>
                  <span className={styles.status}>
                    <Status
                      tone={
                        item.status === "revision_required"
                          ? "warning"
                          : "success"
                      }
                    >
                      {practiceStatusLabel(item.status)}
                    </Status>
                  </span>
                  <time dateTime={item.submittedAt}>
                    {dateFormatter.format(new Date(item.submittedAt))}
                  </time>
                  <span aria-hidden="true" className={styles.arrow}>
                    →
                  </span>
                </Link>
              </li>
            ))}
          </ol>
        </section>
      ) : null}

      {/* Godkjente innsendinger forsvinner ikke — de flyttes hit, slik at
          læreren fortsatt kan slå opp en sak uten at den forurenser køen. */}
      {settled.length > 0 ? (
        <section className={styles.queue} aria-labelledby="practice-settled">
          <h2 className={styles.queueTitle} id="practice-settled">
            Ferdig behandlet
          </h2>
          <p className={styles.queueNote}>
            Godkjente timelister. Tatt vare på for oppslag.
          </p>
          <ol>
            {settled.map((item, index) => (
              <li key={item.submissionId}>
                <Link href={`/teacher/practice/${item.submissionId}`}>
                  <span className={styles.index} aria-hidden="true">
                    {String(index + 1).padStart(2, "0")}
                  </span>
                  <span className={styles.student}>
                    <strong>{item.studentName}</strong>
                    <small>{item.clubName}</small>
                  </span>
                  <span className={styles.assignment}>
                    <strong>{formatDuration(item.totalMinutes)}</strong>
                    <small>
                      Versjon {item.versionNumber} · {item.courseTitle}
                    </small>
                  </span>
                  <span className={styles.status}>
                    <Status tone="success">
                      {practiceStatusLabel(item.status)}
                    </Status>
                  </span>
                  <time dateTime={item.submittedAt}>
                    {dateFormatter.format(new Date(item.submittedAt))}
                  </time>
                  <span aria-hidden="true" className={styles.arrow}>
                    →
                  </span>
                </Link>
              </li>
            ))}
          </ol>
        </section>
      ) : null}
    </main>
  );
}
