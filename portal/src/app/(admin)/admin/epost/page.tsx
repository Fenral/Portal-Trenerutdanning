import Link from "next/link";
import { notFound } from "next/navigation";

import { ConsumeNotice } from "@/components/ui/ConsumeNotice";
import { isAdministrator } from "@/features/access/require-administrator";
import { BackIcon } from "@/features/learning/icons";
import { loadUndeliveredEmails } from "@/features/notifications/undelivered";
import { pageTitle } from "@/lib/brand";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";

import { resendEmailsAction } from "./actions";
import styles from "./page.module.css";

export const metadata = {
  title: pageTitle("E-post som ikke kom fram"),
};

export const dynamic = "force-dynamic";

const dateFormatter = new Intl.DateTimeFormat("nb-NO", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "Europe/Oslo",
});

type PageProps = Readonly<{
  searchParams: Promise<{ notice?: string; antall?: string }>;
}>;

export default async function UndeliveredEmailPage({
  searchParams,
}: PageProps) {
  const [client, query] = await Promise.all([
    createSupabaseServerClient(),
    searchParams,
  ]);
  const {
    data: { user },
  } = await client.auth.getUser();
  if (!user || !(await isAdministrator(user.id, createSupabaseAdminClient()))) {
    notFound();
  }
  const emails = await loadUndeliveredEmails(client);

  return (
    <main className={styles.page} id="main-content" tabIndex={-1}>
      <Link className={styles.backLink} href="/admin">
        <BackIcon />
        Oversikt
      </Link>
      <header className={styles.hero}>
        <h1>E-post som ikke kom fram</h1>
        {emails.length > 1 ? (
          <form action={resendEmailsAction}>
            {emails.map((email) => (
              <input
                key={email.eventId}
                name="event"
                type="hidden"
                value={email.eventId}
              />
            ))}
            <button
              className="nivaa-button nivaa-button--secondary"
              type="submit"
            >
              Send alle på nytt
            </button>
          </form>
        ) : null}
      </header>
      {query.notice ? (
        <>
          <p
            className={styles.notice}
            data-error={query.notice === "feil" || undefined}
            role={query.notice === "feil" ? "alert" : "status"}
          >
            {query.notice === "feil"
              ? "Kunne ikke sende på nytt. Prøv igjen."
              : `${Number(query.antall) || 0} e-post på vei igjen.`}
          </p>
          <ConsumeNotice />
        </>
      ) : null}

      {emails.length === 0 ? (
        <p>Alt har kommet fram.</p>
      ) : (
        <ul className={styles.list}>
          {emails.map((email) => (
            <li key={email.eventId}>
              <div>
                {email.courseRunId && email.enrollmentId ? (
                  <Link
                    href={`/admin/courses/${email.courseRunId}/deltaker/${email.enrollmentId}`}
                  >
                    <strong>{email.recipientName ?? "Ukjent mottaker"}</strong>
                  </Link>
                ) : (
                  <strong>{email.recipientName ?? "Ukjent mottaker"}</strong>
                )}
                <span>{email.recipientEmail}</span>
              </div>
              <div>
                <span>
                  {email.subject}
                  {email.courseTitle ? `, ${email.courseTitle}` : ""}
                </span>
                <small>
                  {email.reason}{" "}
                  {dateFormatter.format(new Date(email.occurredAt))}
                </small>
              </div>
              <form action={resendEmailsAction}>
                <input name="event" type="hidden" value={email.eventId} />
                <button
                  className="nivaa-button nivaa-button--secondary"
                  type="submit"
                >
                  Send på nytt
                  <span className="nivaa-sr-only">
                    {" "}
                    til {email.recipientName}
                  </span>
                </button>
              </form>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
