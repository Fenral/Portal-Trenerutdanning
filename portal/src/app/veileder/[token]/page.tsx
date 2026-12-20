import Image from "next/image";

import { allowAttempt } from "@/features/access/attempt-limit";
import { formatHours, formatMinutes } from "@/features/practice/plan-model";
import {
  loadSupervisorView,
  type SupervisorView,
} from "@/features/practice/supervisor-data";
import {
  confirmationBadge,
  confirmationScope,
  formatConfirmationDate,
  looksLikeSupervisorToken,
} from "@/features/practice/supervisor-link";
import { BRAND_OWNER, BRAND_WORDMARK, pageTitle } from "@/lib/brand";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

import { confirmPracticeAction } from "./actions";
import { SUPERVISOR_PAGE_LIMITS } from "./limits";
import styles from "./page.module.css";

export const metadata = {
  title: pageTitle("Bekreft praksis"),
  // Lenken er personlig: ikke indekser, og ikke lekk den som henviser.
  robots: { index: false, follow: false },
  referrer: "no-referrer" as const,
};

export const dynamic = "force-dynamic";

type PageProps = Readonly<{
  params: Promise<{ token: string }>;
  searchParams: Promise<{ melding?: string }>;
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

const messages: Readonly<Record<string, { text: string; ok: boolean }>> = {
  bekreftet: {
    text: "Takk! Bekreftelsen er lagret, og kurslæreren ser den.",
    ok: true,
  },
  sendt: {
    text: "Takk! Bekreftelsen er lagret, og praksisen er sendt til kurslæreren for endelig godkjenning.",
    ok: true,
  },
  ingenting: {
    text: "Kryss av for loggen, den observerte økta eller begge.",
    ok: false,
  },
  ugyldig: {
    text: "Skriv navnet ditt (minst to tegn). Kommentaren kan være på inntil 2000 tegn.",
    ok: false,
  },
  lenke: {
    text: "Lenken virker ikke lenger. Be deltakeren om en ny.",
    ok: false,
  },
  feil: { text: "Bekreftelsen ble ikke lagret. Prøv igjen.", ok: false },
  "for-mange": {
    text: "Mange forsøk på kort tid. Vent et kvarter og prøv igjen.",
    ok: false,
  },
};

const problems: Readonly<Record<string, string>> = {
  expired:
    "Lenken har gått ut på dato. Be deltakeren eller kurslæreren om en ny.",
  revoked:
    "Lenken er trukket tilbake. Har du fått en nyere lenke, bruk den. Ellers kan du be deltakeren om en ny.",
  invalid:
    "Lenken er ikke gyldig. Sjekk at du har åpnet hele lenken fra e-posten.",
  limited: "Mange forsøk på kort tid. Vent et kvarter og prøv igjen.",
  error: "Siden kunne ikke lastes. Prøv igjen om litt.",
};

export default async function SupervisorPage({
  params,
  searchParams,
}: PageProps) {
  const [{ token }, query] = await Promise.all([params, searchParams]);

  let view: SupervisorView | { state: "limited" | "error" };
  if (!looksLikeSupervisorToken(token)) {
    view = { state: "invalid" };
  } else if (!(await allowAttempt("veileder", token, SUPERVISOR_PAGE_LIMITS))) {
    view = { state: "limited" };
  } else {
    try {
      view = await loadSupervisorView(createSupabaseAdminClient(), token);
    } catch {
      view = { state: "error" };
    }
  }

  const message = query.melding ? messages[query.melding] : undefined;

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
            <p className={styles.error} role="alert">
              {problems[view.state]}
            </p>
          </section>
        ) : (
          <ValidPage message={message} token={token} view={view} />
        )}
      </div>
    </main>
  );
}

function ValidPage({
  message,
  token,
  view,
}: Readonly<{
  message: { text: string; ok: boolean } | undefined;
  token: string;
  view: Extract<SupervisorView, { state: "valid" }>;
}>) {
  const total = view.entries.reduce((sum, entry) => sum + entry.minutes, 0);
  const deliveries = view.entries.filter(
    (entry) => entry.category === "delivery",
  );

  return (
    <>
      <header className={styles.head}>
        <h1>Bekreft praksis for {view.studentName}</h1>
        <p className={styles.lead}>
          {view.submitsPractice
            ? `${view.studentName} har ført ferdig praksisen og sendt den til deg. Se over praksisloggen og bekreft det du kan stå inne for. Når du bekrefter loggen, går praksisen til kurslæreren, som gjør den endelige godkjenningen.`
            : `${view.studentName} har oppgitt deg som veileder i klubben. Se over praksisloggen og bekreft det du kan stå inne for. Kurslæreren gjør den endelige godkjenningen.`}
        </p>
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

      {message ? (
        <p
          className={message.ok ? styles.notice : styles.error}
          role={message.ok ? "status" : "alert"}
        >
          {message.text}
        </p>
      ) : null}

      {view.confirmation ? (
        <section className={styles.confirmed}>
          <p className={styles.badge}>
            <svg aria-hidden="true" viewBox="0 0 20 20">
              <path d="M4.5 10.2 8 13.5 15.5 5.8" />
            </svg>
            {confirmationBadge(view.confirmation)}
          </p>
          <p>
            {confirmationScope(view.confirmation)}, med{" "}
            {view.confirmation.confirmedEntryCount} økter og{" "}
            {formatHours(view.confirmation.confirmedMinutes)} t. Er det ført
            flere økter siden, kan du bekrefte på nytt.
          </p>
        </section>
      ) : null}

      <section aria-labelledby="logg-tittel" className={styles.card}>
        <h2 id="logg-tittel">
          Praksislogg
          <span>
            {view.entries.length} økter · {formatHours(total)} t
          </span>
        </h2>
        {view.entries.length === 0 ? (
          <p>Ingen økter er ført ennå.</p>
        ) : (
          <div className={styles.tableWrap}>
            <table className={styles.table}>
              <thead>
                <tr>
                  <th scope="col">Dato</th>
                  <th scope="col">Tema</th>
                  <th scope="col">Målgruppe</th>
                  <th scope="col">Hører til</th>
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
                      {entry.category === "planning" ? (
                        <span className={styles.tag}>Planlegging</span>
                      ) : null}
                    </td>
                    <td>{entry.targetGroup ?? "–"}</td>
                    <td>{entry.requirementTitle ?? "Annen praksis"}</td>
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

      <section aria-labelledby="bekreft" className={styles.card}>
        <h2 id="bekreft">Din bekreftelse</h2>
        <form action={confirmPracticeAction} className={styles.form}>
          <input name="token" type="hidden" value={token} />
          <fieldset>
            <legend>Hva kan du bekrefte?</legend>
            <label className={styles.check}>
              <input name="logConfirmed" type="checkbox" />
              <span>
                Praksisloggen stemmer
                <small>Øktene over er gjennomført slik de er ført.</small>
              </span>
            </label>
            <label className={styles.check}>
              <input name="sessionObserved" type="checkbox" />
              <span>
                Jeg har observert en økt
                <small>
                  Du så {view.studentName} lede en økt og ga tilbakemelding.
                </small>
              </span>
            </label>
          </fieldset>
          {deliveries.length > 0 ? (
            <label className={styles.field}>
              <span>Hvilken økt observerte du? (valgfritt)</span>
              <select defaultValue="" name="observedEntryId">
                <option value="">Velg økt</option>
                {deliveries.map((entry) => (
                  <option key={entry.id} value={entry.id}>
                    {shortDate.format(asDate(entry.occurredOn))}:{" "}
                    {entry.theme.slice(0, 60)}
                  </option>
                ))}
              </select>
            </label>
          ) : null}
          <label className={styles.field}>
            <span>Kommentar og vurdering (valgfritt)</span>
            <textarea
              maxLength={2000}
              name="comment"
              placeholder="Kort om hvordan økta gikk, og det du vil kurslæreren skal vite."
              rows={4}
            />
          </label>
          <label className={styles.field}>
            <span>Ditt navn</span>
            <input
              autoComplete="name"
              defaultValue={view.supervisorName}
              maxLength={120}
              minLength={2}
              name="supervisorName"
              required
            />
          </label>
          <button className="nivaa-button nivaa-button--primary" type="submit">
            Bekreft
          </button>
          <p className={styles.help}>
            Lenken virker til {formatConfirmationDate(view.expiresAt)} og
            gjelder bare denne praksisloggen. Ikke del den videre.
          </p>
        </form>
      </section>
    </>
  );
}
