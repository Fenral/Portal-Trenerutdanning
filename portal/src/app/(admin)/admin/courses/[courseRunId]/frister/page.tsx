import { Notice } from "@/components/ui/Notice";
import Link from "next/link";
import { notFound } from "next/navigation";

import { ConsumeNotice } from "@/components/ui/ConsumeNotice";
import { isAdministrator } from "@/features/access/require-administrator";
import { BackIcon } from "@/features/learning/icons";
import { pageTitle } from "@/lib/brand";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";

import courseStyles from "../page.module.css";
import { DeadlineForm } from "./DeadlineForm";
import { loadCourseDeadlines } from "./data";
import styles from "./frister.module.css";

export const dynamic = "force-dynamic";

export const metadata = {
  title: pageTitle("Frister"),
};

type PageProps = Readonly<{
  params: Promise<{ courseRunId: string }>;
  searchParams: Promise<{ deltaker?: string; notice?: string }>;
}>;

/** Fristene for de tre forsøkene, for hele kurset eller én deltaker. */
export default async function AdminCourseDeadlinesPage({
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
    .select("id,title")
    .eq("id", courseRunId)
    .maybeSingle();
  if (course.error || !course.data) notFound();

  const deadlines = await loadCourseDeadlines(admin, courseRunId);
  const path = `/admin/courses/${courseRunId}/frister`;
  const participant = query.deltaker
    ? deadlines.participants.find(
        (candidate) => candidate.enrollmentId === query.deltaker,
      )
    : null;
  if (participant === undefined) notFound();
  const rows = participant
    ? deadlines.rowsFor(participant.enrollmentId)
    : deadlines.rows;
  const exhausted = deadlines.participants.filter(
    (candidate) => candidate.exhausted.length > 0,
  );

  return (
    <main className={courseStyles.page} id="main-content" tabIndex={-1}>
      <Link
        className={courseStyles.backLink}
        href={participant ? path : `/admin/courses/${courseRunId}`}
      >
        <BackIcon />
        {participant ? "Frister for hele kurset" : course.data.title}
      </Link>
      <header className={courseStyles.hero}>
        <h1>{participant ? `Frister for ${participant.name}` : "Frister"}</h1>
      </header>
      {query.notice === "lagret" ? (
        <>
          <Notice tone="success">Fristene er lagret.</Notice>
          <ConsumeNotice />
        </>
      ) : null}

      {rows.length === 0 ? (
        <p>Kurset har ingen krav med frist ennå.</p>
      ) : (
        <DeadlineForm
          courseRunId={courseRunId}
          enrollmentId={participant?.enrollmentId ?? null}
          // Nøkkelen følger innholdet, så skjemaet får nye verdier etter lagring.
          key={JSON.stringify([participant?.enrollmentId, rows])}
          rows={rows}
        />
      )}

      {participant || rows.length === 0 ? null : (
        <>
          {exhausted.length > 0 ? (
            <section aria-labelledby="exhausted-title">
              <h2 id="exhausted-title">Ingen forsøk igjen</h2>
              <ul className={styles.people}>
                {exhausted.map((candidate) => (
                  <li key={candidate.enrollmentId}>
                    <Link
                      className="nivaa-row-button"
                      href={`${path}?deltaker=${candidate.enrollmentId}`}
                    >
                      <strong>{candidate.name}</strong>
                      <span>{candidate.exhausted.join(", ")}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
          <details className="ds-details">
            <summary>
              <h2>Endre for én deltaker</h2>
            </summary>
            <ul className={styles.people}>
              {deadlines.participants.map((candidate) => (
                <li key={candidate.enrollmentId}>
                  <Link
                    className="nivaa-row-button"
                    href={`${path}?deltaker=${candidate.enrollmentId}`}
                  >
                    {candidate.name}
                  </Link>
                </li>
              ))}
            </ul>
          </details>
          <details className="ds-details">
            <summary>
              <h2>Slik virker forsøkene</h2>
            </summary>
            <p className={styles.about}>
              Alle krav med frist har tre forsøk. Leveres det ikke innen
              fristen, eller blir det ikke godkjent, er forsøket brukt. Etter
              tre er det stopp. Egne frister for en deltaker beholdes når du
              endrer for hele kurset.
            </p>
          </details>
        </>
      )}
    </main>
  );
}
