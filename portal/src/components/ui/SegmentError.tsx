"use client";

import Link from "next/link";
import { useEffect } from "react";

import styles from "./SegmentError.module.css";

/**
 * Delt feilflate for rotsegmentene. Teksten sier hva brukeren kan gjøre nå,
 * ikke hva som gikk galt teknisk — feilmeldingen fra serveren er bevisst
 * ikke vist, siden den kan lekke spørringsdetaljer.
 */
export function SegmentError({
  error,
  retry,
  homeHref,
  homeLabel,
}: Readonly<{
  error: Error & { digest?: string };
  retry: () => void;
  homeHref: string;
  homeLabel: string;
}>) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <main className={styles.page} id="main-content" tabIndex={-1}>
      <span aria-hidden="true" className={styles.icon}>
        <svg viewBox="0 0 24 24">
          <path d="M12 8v5m0 3.5v.1" />
          <circle cx="12" cy="12" r="9" />
        </svg>
      </span>
      <h1>Noe gikk galt her</h1>
      <p>
        Vi fikk ikke hentet innholdet på denne siden. Det skyldes som regel en
        midlertidig feil. Prøv igjen — hjelper det ikke, gå tilbake og forsøk på
        nytt om litt.
      </p>
      <div className={styles.actions}>
        <button
          className="ds-button"
          data-variant="primary"
          onClick={() => retry()}
          type="button"
        >
          Prøv igjen
        </button>
        <Link className="ds-button" data-variant="secondary" href={homeHref}>
          {homeLabel}
        </Link>
      </div>
      {error.digest ? (
        <p className={styles.reference}>
          Oppgi denne referansen hvis du melder fra om feilen:{" "}
          <code>{error.digest}</code>
        </p>
      ) : null}
    </main>
  );
}
