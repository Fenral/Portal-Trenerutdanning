import { Notice } from "@/components/ui/Notice";
import Link from "next/link";
import { notFound } from "next/navigation";

import { ConsumeNotice } from "@/components/ui/ConsumeNotice";
import { isAdministrator } from "@/features/access/require-administrator";
import { emptySession } from "@/features/courses/season";
import { sessionDraftFrom } from "@/features/courses/session-changes";
import { BackIcon } from "@/features/learning/icons";
import { pageTitle } from "@/lib/brand";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";

import courseStyles from "../page.module.css";
import { loadSessions } from "./data";
import { CancelSessionForm, SessionForm } from "./SessionForms";
import styles from "./samlinger.module.css";

export const dynamic = "force-dynamic";

export const metadata = {
  title: pageTitle("Samlinger"),
};

const notices: Readonly<Record<string, string>> = {
  lagret: "Samlingen er lagret.",
  "lagret-tavle":
    "Samlingen er lagret, og deltakerne har fått beskjed på tavla.",
  "lagt-til": "Samlingen er lagt til.",
  "lagt-til-tavle":
    "Samlingen er lagt til, og deltakerne har fått beskjed på tavla.",
  "kontakt-feil":
    "Samlingen er lagret, men ikke kontakten i klubben. Prøv en gang til.",
  "timer-feil":
    "Samlingen er lagret, men ikke timene i oppmøtet. Prøv en gang til.",
  avlyst: "Samlingen er avlyst, og deltakerne har fått beskjed på tavla.",
};

const dateRange = new Intl.DateTimeFormat("nb-NO", {
  dateStyle: "medium",
  timeZone: "Europe/Oslo",
});

type PageProps = Readonly<{
  params: Promise<{ courseRunId: string }>;
  searchParams: Promise<{ notice?: string; samling?: string }>;
}>;

/** Utdanningsansvarlig endrer, legger til og avlyser samlinger på ett kurs. */
export default async function AdminCourseSessionsPage({
  params,
  searchParams,
}: PageProps) {
  const [{ courseRunId }, query, client] = await Promise.all([
    params,
    searchParams,
    createSupabaseServerClient(),
  ]);
  const {
    data: { user },
  } = await client.auth.getUser();
  const admin = createSupabaseAdminClient();
  if (!user || !(await isAdministrator(user.id, admin))) notFound();

  const course = await admin
    .from("course_runs")
    .select("id,title,location_name")
    .eq("id", courseRunId)
    .maybeSingle();
  if (course.error || !course.data) notFound();
  const sessions = await loadSessions(admin, courseRunId);
  const now = new Date();
  const regularCount = sessions.filter((s) => s.type === "regular").length;
  const notice = query.notice ? notices[query.notice] : undefined;

  return (
    <main className={courseStyles.page} id="main-content" tabIndex={-1}>
      <Link
        className={courseStyles.backLink}
        href={`/admin/courses/${courseRunId}`}
      >
        <BackIcon />
        {course.data.title}
      </Link>
      <header className={courseStyles.hero}>
        <h1>Samlinger</h1>
      </header>
      {notice ? (
        <>
          <Notice tone="success">{notice}</Notice>
          <ConsumeNotice />
        </>
      ) : null}

      {/* Nøklene følger innholdet, så skjemaene får nye verdier etter lagring. */}
      <ul className={styles.list}>
        {sessions.map((session) => (
          <li id={session.id} key={JSON.stringify(session)}>
            <details
              className={styles.row}
              open={query.samling === session.id || undefined}
            >
              <summary>
                <strong>{session.title}</strong>
                <span>
                  {dateRange.formatRange(
                    new Date(session.startsAt),
                    new Date(session.endsAt),
                  )}
                  {session.location ? ` · ${session.location}` : ""}
                </span>
              </summary>
              <div className={styles.body}>
                <Link
                  className={`ds-button ${styles.program}`}
                  data-variant="secondary"
                  href={`/admin/courses/${courseRunId}/samlinger/${session.id}`}
                >
                  Program
                  <span className="nivaa-sr-only">
                    , undervisere og presentasjon for {session.title}
                  </span>
                </Link>
                <SessionForm
                  courseRunId={courseRunId}
                  initialDraft={sessionDraftFrom(session)}
                  sessionId={session.id}
                />
                {new Date(session.startsAt) > now ? (
                  <CancelSessionForm
                    courseRunId={courseRunId}
                    sessionId={session.id}
                    title={session.title}
                  />
                ) : null}
              </div>
            </details>
          </li>
        ))}
      </ul>

      <details className="ds-details" key={`ny-${sessions.length}`}>
        <summary>
          <h2>Ny samling</h2>
        </summary>
        <SessionForm
          courseRunId={courseRunId}
          initialDraft={{
            ...emptySession(regularCount + 1),
            location: course.data.location_name ?? "",
          }}
        />
      </details>
    </main>
  );
}
