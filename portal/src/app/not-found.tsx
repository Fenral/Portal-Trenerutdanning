import Link from "next/link";
import { unstable_rethrow } from "next/navigation";

import styles from "@/components/ui/SegmentError.module.css";
import { homePathForUser } from "@/features/access/session";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const metadata = {
  title: "Fant ikke siden · Trenerutdanning",
};

const homeLabels: Readonly<Record<string, string>> = {
  "/admin": "Til administrasjonen",
  "/teacher": "Til kurslæreroversikten",
  "/student": "Til min læring",
};

/**
 * Hovedknappen tar brukeren til sin egen startside. Rollen slås opp på samme
 * måte som etter innlogging; uten sesjon (eller hvis oppslaget feiler) blir
 * forsiden eneste valg, i stedet for å sende alle til deltakerflaten.
 */
async function resolveHome(): Promise<string | null> {
  try {
    const client = await createSupabaseServerClient();
    const {
      data: { user },
    } = await client.auth.getUser();
    return user ? await homePathForUser(user.id) : null;
  } catch (error) {
    unstable_rethrow(error);
    return null;
  }
}

export default async function NotFound() {
  const home = await resolveHome();
  const homeLabel = home ? homeLabels[home] : undefined;

  return (
    <main className={styles.page} id="main-content" tabIndex={-1}>
      <span aria-hidden="true" className={styles.icon}>
        <svg viewBox="0 0 24 24">
          <circle cx="11" cy="11" r="7" />
          <path d="m16.5 16.5 4 4" />
        </svg>
      </span>
      <h1>Vi fant ikke denne siden</h1>
      <p>
        Adressen finnes ikke, eller så er innholdet flyttet. Har du fulgt en
        lenke fra en e-post, kan den være utdatert.
      </p>
      <div className={styles.actions}>
        {home && homeLabel ? (
          <>
            <Link className="nivaa-button nivaa-button--primary" href={home}>
              {homeLabel}
            </Link>
            <Link className="nivaa-button nivaa-button--secondary" href="/">
              Til forsiden
            </Link>
          </>
        ) : (
          <Link className="nivaa-button nivaa-button--primary" href="/">
            Til forsiden
          </Link>
        )}
      </div>
    </main>
  );
}
