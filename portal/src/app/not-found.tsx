import Link from "next/link";

import styles from "@/components/ui/SegmentError.module.css";

export const metadata = {
  title: "Fant ikke siden · Trenerutdanning",
};

export default function NotFound() {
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
        <Link className="nivaa-button nivaa-button--primary" href="/student">
          Til min læring
        </Link>
        <Link className="nivaa-button nivaa-button--secondary" href="/">
          Til forsiden
        </Link>
      </div>
    </main>
  );
}
