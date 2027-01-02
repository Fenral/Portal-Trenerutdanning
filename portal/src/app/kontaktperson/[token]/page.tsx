import { Notice } from "@/components/ui/Notice";
import Image from "next/image";

import { allowAttempt } from "@/features/access/attempt-limit";
import { formatHours, formatMinutes } from "@/features/practice/plan-model";
import {
  loadSupervisorView,
  type SupervisorView,
} from "@/features/practice/supervisor-data";
import {
  formatConfirmationDate,
  looksLikeSupervisorToken,
} from "@/features/practice/supervisor-link";
import { BRAND_OWNER, BRAND_WORDMARK, pageTitle } from "@/lib/brand";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

import { MentorAnswerForm } from "./MentorAnswerForm";
import { SUPERVISOR_PAGE_LIMITS } from "./limits";
import styles from "./page.module.css";

export const metadata = {
  title: pageTitle("Godkjenn praksis"),
  // Lenken er personlig: ikke indekser, og ikke lekk den som henviser.
  robots: { index: false, follow: false },
  referrer: "no-referrer" as const,
};

export const dynamic = "force-dynamic";

type PageProps = Readonly<{
  params: Promise<{ token: string }>;
}>;

const shortDate = new Intl.DateTimeFormat("nb-NO", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "Europe/Oslo",
});

function asDate(value: string): Date {
  return new Date(`${value.slice(0, 10)}T12:00:00Z`);
}

const problems: Readonly<Record<string, string>> = {
  expired: "Lenken har gått ut på dato. Be deltakeren sende praksisen på nytt.",
  revoked:
    "Praksisen er tatt tilbake eller avgjort. Har du fått en nyere lenke, bruk den.",
  invalid:
    "Lenken er ikke gyldig. Sjekk at du har åpnet hele lenken fra e-posten.",
  limited: "Mange forsøk på kort tid. Vent et kvarter og prøv igjen.",
  error: "Siden kunne ikke lastes. Prøv igjen om litt.",
};

export default async function SupervisorPage({ params }: PageProps) {
  const { token } = await params;

  let view: SupervisorView | { state: "limited" | "error" };
  if (!looksLikeSupervisorToken(token)) {
    view = { state: "invalid" };
  } else if (
    !(await allowAttempt("kontaktperson", token, SUPERVISOR_PAGE_LIMITS))
  ) {
    view = { state: "limited" };
  } else {
    try {
      view = await loadSupervisorView(createSupabaseAdminClient(), token);
    } catch {
      view = { state: "error" };
    }
  }

  return (
    <main className={styles.shell} id="main-content" tabIndex={-1}>
      <div className={styles.page}>
        <div className={styles.brand}>
          <Image alt="" height={44} priority src="/ngf-skjold.png" width={38} />
          <span>
            <strong>{BRAND_WORDMARK}</strong>
            <small>{BRAND_OWNER}</small>
          </span>
        </div>

        {view.state !== "valid" ? (
          <section className={styles.card}>
            <h1>Lenken kan ikke brukes</h1>
            <p className="ds-validation-message" role="alert">
              {problems[view.state]}
            </p>
          </section>
        ) : (
          <ValidPage token={token} view={view} />
        )}
      </div>
    </main>
  );
}

function ValidPage({
  token,
  view,
}: Readonly<{
  token: string;
  view: Extract<SupervisorView, { state: "valid" }>;
}>) {
  const total = view.entries.reduce((sum, entry) => sum + entry.minutes, 0);

  return (
    <>
      <header className={styles.head}>
        <h1>Praksisen til {view.studentName}</h1>
        <dl className={styles.facts}>
          <div>
            <dt>Klubb</dt>
            <dd>{view.clubName ?? "Ikke oppgitt"}</dd>
          </div>
          <div>
            <dt>Nivå</dt>
            <dd>Trener {view.level}</dd>
          </div>
          <div>
            <dt>Kurs</dt>
            <dd>{view.courseTitle}</dd>
          </div>
          <div>
            <dt>Ført</dt>
            <dd>
              {formatHours(total)} av {formatHours(view.requiredMinutes)} t
            </dd>
          </div>
        </dl>
      </header>

      {view.answer ? (
        <Notice tone="success">
          {view.answer === "approved"
            ? "Takk! Du har godkjent praksisen."
            : `Takk! Svaret er sendt til ${view.studentName}, som kan rette og sende på nytt.`}
        </Notice>
      ) : view.previousComment ? (
        <section className={styles.card}>
          <h2>Dette skrev du sist</h2>
          <p>{view.previousComment}</p>
        </section>
      ) : null}

      <section aria-labelledby="logg-tittel" className={styles.card}>
        <h2 id="logg-tittel">
          Praksislogg
          <span>
            {view.entries.length} {view.entries.length === 1 ? "økt" : "økter"}{" "}
            · {formatHours(total)} t
          </span>
        </h2>
        {view.entries.length === 0 ? (
          <p>Ingen økter er ført ennå.</p>
        ) : (
          <div className={styles.tableWrap}>
            <table className={`ds-table ${styles.table}`}>
              <thead>
                <tr>
                  <th scope="col">Dato</th>
                  <th scope="col">Tema</th>
                  <th className={styles.wide} scope="col">
                    Målgruppe
                  </th>
                  <th className={styles.wide} scope="col">
                    Hører til
                  </th>
                  <th className={styles.num} scope="col">
                    Tid
                  </th>
                </tr>
              </thead>
              <tbody>
                {view.entries.map((entry) => (
                  <tr key={entry.id}>
                    <td className={styles.when}>
                      {shortDate.format(asDate(entry.occurredOn))}
                    </td>
                    <td>
                      {entry.theme}
                      <span className={styles.narrow}>
                        {[
                          entry.targetGroup,
                          entry.requirementTitle ?? "Annen praksis",
                        ]
                          .filter(Boolean)
                          .join(" · ")}
                      </span>
                      {entry.category === "planning" ? (
                        <span className={styles.tag}>Planlegging</span>
                      ) : null}
                      {entry.plan || entry.evaluation ? (
                        <details>
                          <summary>Plan og evaluering</summary>
                          {entry.plan ? <p>Plan: {entry.plan}</p> : null}
                          {entry.evaluation ? (
                            <p>Evaluering: {entry.evaluation}</p>
                          ) : null}
                        </details>
                      ) : null}
                    </td>
                    <td className={styles.wide}>{entry.targetGroup ?? "–"}</td>
                    <td className={styles.wide}>
                      {entry.requirementTitle ?? "Annen praksis"}
                    </td>
                    <td className={styles.num}>
                      {formatMinutes(entry.minutes)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {view.requirements.length > 0 ? (
        <section aria-labelledby="krav-tittel" className={styles.card}>
          <h2 id="krav-tittel">Kommentarer fra {view.studentName}</h2>
          <dl className={styles.notes}>
            {view.requirements.map((requirement) => (
              <div key={requirement.title}>
                <dt>{requirement.title}</dt>
                <dd>{requirement.note}</dd>
              </div>
            ))}
          </dl>
        </section>
      ) : null}

      {view.answer ? null : (
        <section aria-labelledby="svar" className={styles.card}>
          <h2 id="svar">Ditt svar</h2>
          <MentorAnswerForm mentorName={view.supervisorName} token={token} />
          <p className={styles.help}>
            Lenken er personlig og virker til{" "}
            {formatConfirmationDate(view.expiresAt)}. Ikke del den.
          </p>
        </section>
      )}
    </>
  );
}
