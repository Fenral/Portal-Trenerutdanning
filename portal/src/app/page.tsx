import Image from "next/image";
import Link from "next/link";
import { redirect } from "next/navigation";

import { BRAND_OWNER, BRAND_WORDMARK, pageTitle } from "@/lib/brand";
import { isDemoMode } from "@/lib/supabase/environment";

import styles from "./page.module.css";

export const metadata = {
  title: pageTitle("Velg inngang"),
};

/**
 * Forsiden har bare fire valg: utforsk portalen, eller gå inn som én av de
 * tre rollene. «Utforsk portalen» går inn som demostudenten Henrik, som er
 * tatt opp på Trener 1, 2 og 3, slik at alle nivåene kan vises fra
 * kursvalget i menyen. Den står først og fremhevet.
 */
const choices = [
  {
    title: "Utforsk portalen",
    persona: "Henrik Aas · Trener 1, 2 og 3",
    description:
      "Se læringsløpet på alle tre nivåene. Bytt mellom Trener 1, 2 og 3 øverst i menyen.",
    cta: "Utforsk portalen",
    href: "/test-login?as=student-t2",
    featured: true,
    icon: (
      <>
        <circle cx="12" cy="12" r="8.6" />
        <path d="M15.6 8.4l-2.1 5.1-5.1 2.1 2.1-5.1z" />
      </>
    ),
  },
  {
    title: "Student",
    persona: "Selma Dahl · Trener 3",
    description:
      "Kurstidslinje, pensum, quiz, praksistimer og innlevering, helt frem til diplomet.",
    cta: "Start som student",
    href: "/test-login?as=student-selma",
    featured: false,
    icon: (
      <>
        <circle cx="12" cy="8" r="3.4" />
        <path d="M4.8 20a7.2 7.2 0 0 1 14.4 0" />
      </>
    ),
  },
  {
    title: "Kurslærer",
    persona: "Liv Trener 3 · Losby GK",
    description:
      "Hele kullet med trafikklys og filtre, vurderingskø, praksisgodkjenning og oppmøte.",
    cta: "Start som kurslærer",
    href: "/test-login?as=teacher-t3",
    featured: false,
    icon: (
      <>
        <path d="M6 4h12v16H6z" />
        <path d="M9 4V2.8h6V4" />
        <path d="M9.2 12.4l2 2 3.6-4" />
      </>
    ),
  },
  {
    title: "Administrator",
    persona: "Ada Admin · NGF",
    description:
      "Driftskø, kursportefølje, tilganger, rapporter i Excel/PDF og objektivt AI-søk.",
    cta: "Start som administrator",
    href: "/test-login?as=admin",
    featured: false,
    icon: (
      <>
        <path d="M4 7h16M4 12h16M4 17h16" />
        <circle cx="9" cy="7" r="2" />
        <circle cx="15" cy="12" r="2" />
        <circle cx="8" cy="17" r="2" />
      </>
    ),
  },
] as const;

export default function Home() {
  // Rollevelgeren er en demoflate: uten demo-modus finnes ikke test-login,
  // så lenkene ville vært blindveier. Da hører brukeren hjemme i portalen.
  if (!isDemoMode()) {
    redirect("/logg-inn");
  }

  return (
    <>
      <header className={styles.topbar}>
        <span className={styles.brand}>
          <Image
            alt=""
            aria-hidden="true"
            className={styles.brandMark}
            height={36}
            priority
            src="/ngf-skjold.png"
            width={36}
          />
          <span>{BRAND_WORDMARK}</span>
          <span className={styles.brandOwner}>{BRAND_OWNER}</span>
        </span>
        <span className={styles.demoBadge}>Demo · fiktive data</span>
      </header>

      <main className={styles.page} id="main-content" tabIndex={-1}>
        <section aria-labelledby="valg-tittel" className={styles.choices}>
          <div className={styles.sectionHead}>
            <p className="nivaa-eyebrow">Trenerutdanning · demo</p>
            <h1 id="valg-tittel">Hvordan vil du gå inn?</h1>
          </div>

          <nav aria-label="Inngang til portalen">
            <ul className={styles.choiceGrid}>
              {choices.map((choice) => (
                <li
                  className={
                    choice.featured
                      ? `${styles.choiceCard} ${styles.choiceCardFeatured}`
                      : styles.choiceCard
                  }
                  key={choice.title}
                >
                  <span aria-hidden="true" className={styles.choiceIcon}>
                    <svg viewBox="0 0 24 24">{choice.icon}</svg>
                  </span>
                  <h2>{choice.title}</h2>
                  <p className={styles.choicePersona}>{choice.persona}</p>
                  <p>{choice.description}</p>
                  {/* Lenken er bare handlingen; ::after strekker treffflaten
                      over hele kortet, så beskrivelsen slipper å leses opp
                      på nytt ved hvert tabstopp. */}
                  <Link className={styles.choiceGo} href={choice.href}>
                    {choice.cta} <span aria-hidden="true">→</span>
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        </section>
      </main>

      <footer className={styles.footer}>
        <p>
          Demonstrasjonsmiljø · ingen ekte persondata · tilbakemeldinger mottas
          med takk
        </p>
      </footer>
    </>
  );
}
