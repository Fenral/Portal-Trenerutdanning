import Link from "next/link";

import { MY_COURSES_PATH } from "@/features/courses/my-courses";
import styles from "@/components/ui/SegmentError.module.css";

export const metadata = {
  title: "Fant ikke kurset · Trenerutdanning",
};

/**
 * Den app-vide 404-siden forklarer ingenting for en student som nettopp ble
 * trukket fra kurset mens kursvelgeren lå åpen i fanen: hun klikker
 * «Fortsett» på sitt eget kort og lander på en generisk feilside uten vei
 * tilbake. Denne sier hva som mest sannsynlig har skjedd, og gir veien.
 */
export default function StudentNotFound() {
  return (
    <main className={styles.page} id="main-content" tabIndex={-1}>
      <span aria-hidden="true" className={styles.icon}>
        <svg viewBox="0 0 24 24">
          <circle cx="11" cy="11" r="7" />
          <path d="m16.5 16.5 4 4" />
        </svg>
      </span>
      <h1>Du har ikke tilgang til dette kurset</h1>
      <p>
        Enten finnes ikke siden, eller så er ikke påmeldingen din aktiv lenger.
        Kursene du har tilgang til ligger under «Mine kurs».
      </p>
      <div className={styles.actions}>
        <Link
          className="ds-button"
          data-variant="primary"
          href={MY_COURSES_PATH}
        >
          Mine kurs
        </Link>
        <Link
          className="ds-button"
          data-variant="secondary"
          href="/student/messages"
        >
          Kontakt kurslæreren
        </Link>
      </div>
    </main>
  );
}
