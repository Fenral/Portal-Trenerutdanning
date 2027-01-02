import { Notice } from "@/components/ui/Notice";
import Link from "next/link";
import { notFound } from "next/navigation";

import { ConsumeNotice } from "@/components/ui/ConsumeNotice";
import { isAdministrator } from "@/features/access/require-administrator";
import { BackIcon } from "@/features/learning/icons";
import { pageTitle } from "@/lib/brand";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";

import courseStyles from "../[courseRunId]/page.module.css";
import { loadYouthDrive } from "./data";
import styles from "./ungdomsdriven.module.css";
import { AttendanceForm, ListForm } from "./YouthDriveForms";

export const dynamic = "force-dynamic";

export const metadata = {
  title: pageTitle("Ungdomsdriven"),
};

const NOTICES: Readonly<Record<string, string>> = {
  liste: "Lista er lagret.",
  oppmote: "Oppmøtet er lagret.",
};

/** Hvem som har valgt Ungdomsdriven, og hvem som møtte. */
export default async function AdminYouthDrivePage({
  searchParams,
}: Readonly<{ searchParams: Promise<{ aar?: string; notice?: string }> }>) {
  const [query, client] = await Promise.all([
    searchParams,
    createSupabaseServerClient(),
  ]);
  const {
    data: { user },
  } = await client.auth.getUser();
  const admin = createSupabaseAdminClient();
  if (!user || !(await isAdministrator(user.id, admin))) notFound();

  const view = await loadYouthDrive(admin, Number(query.aar) || null);
  const notice = query.notice ? NOTICES[query.notice] : undefined;

  return (
    <main className={courseStyles.page} id="main-content" tabIndex={-1}>
      <Link className={courseStyles.backLink} href="/admin/courses">
        <BackIcon />
        Kurs
      </Link>
      <header className={courseStyles.hero}>
        <h1>Ungdomsdriven{view ? ` ${view.year}` : ""}</h1>
        {view ? <p>{view.dateLabel}</p> : null}
      </header>
      {notice ? (
        <>
          <Notice tone="success">{notice}</Notice>
          <ConsumeNotice />
        </>
      ) : null}

      {view === null ? (
        <p>Ingen Trener 1-kurs har Ungdomsdriven som samling ennå.</p>
      ) : (
        <>
          {view.participants.length > 0 && view.started ? (
            <AttendanceForm
              // Nøkkelen følger innholdet, så skjemaet får nye verdier etter lagring.
              key={JSON.stringify(view.participants)}
              participants={view.participants}
              year={view.year}
            />
          ) : null}
          {view.participants.length > 0 && !view.started ? (
            <section aria-labelledby="participants-title">
              <h2 id="participants-title">Påmeldt</h2>
              <ul className={styles.preview}>
                {view.participants.map((person) => (
                  <li className="nivaa-click-row" key={person.enrollmentId}>
                    <span>
                      <Link
                        className="nivaa-click-link"
                        href={`/admin/courses/${person.courseRunId}#deltaker-${person.enrollmentId}`}
                      >
                        <strong>{person.name}</strong>
                      </Link>
                      <small>{person.courseTitle}</small>
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
          <details
            className="ds-details"
            key={query.notice ?? "liste"}
            open={view.participants.length === 0}
          >
            <summary>
              <h2>Last opp påmeldingsliste</h2>
            </summary>
            <ListForm key={view.year} year={view.year} />
          </details>
          <details className="ds-details">
            <summary>
              <h2>Slik virker det</h2>
            </summary>
            <p className={styles.about}>
              Deltakerne på lista kobles til Trener 1-kurset sitt på e-post, og
              ser samlingen i portalen. De som ikke møtte, legges på Oversikt
              under «Faktureres». Ungdomsdriven teller ikke mot oppmøtekravet.
            </p>
          </details>
          {view.years.length > 1 ? (
            <nav aria-label="Andre år" className={styles.years}>
              {view.years
                .filter((year) => year !== view.year)
                .map((year) => (
                  <Link
                    href={`/admin/courses/ungdomsdriven?aar=${year}`}
                    key={year}
                  >
                    {year}
                  </Link>
                ))}
            </nav>
          ) : null}
        </>
      )}
    </main>
  );
}
