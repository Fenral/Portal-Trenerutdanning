import Image from "next/image";
import Link from "next/link";
import { redirect } from "next/navigation";

import { SportsMorph } from "@/features/landing/SportsMorph";
import { BRAND_OWNER, BRAND_WORDMARK, pageTitle } from "@/lib/brand";
import { isDemoMode } from "@/lib/supabase/environment";

import styles from "./page.module.css";

export const metadata = {
  title: pageTitle("Velg rolle"),
};

/** Primærhandlingen går rett inn i studentens læringsløp. */
const EXPLORE_HREF = "/test-login?as=student-selma";

const roles = [
  {
    title: "Student",
    persona: "Selma Dahl · Trener 3",
    description:
      "Kurstidslinje, pensum, quiz, praksistimer og innlevering, helt frem til diplomet.",
    cta: "Start som student",
    href: "/test-login?as=student-selma",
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
    redirect("/student");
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
        <section className={styles.hero}>
          <div>
            <p className="nivaa-eyebrow">Trenerutdanning for norsk idrett</p>
            <h1>
              Ett læringsløp.
              <br />
              Tre idretter.
              <br />
              Én portal.
            </h1>
            <p className={styles.lede}>
              Trenerutdanning samler kurs, praksis og vurdering på ett sted.
              Golf, innebandy og svømming følger det samme løpet — med sitt eget
              fagstoff.
            </p>
            <div className={styles.actions}>
              <Link
                className="nivaa-button nivaa-button--primary"
                href={EXPLORE_HREF}
              >
                Utforsk læringsløpet
              </Link>
              <Link
                className="nivaa-button nivaa-button--secondary"
                href="#roller"
              >
                Velg rolle først
              </Link>
            </div>
            <ul className={styles.heroMeta}>
              <li>
                <strong>3</strong> idretter i pilot
              </li>
              <li>
                <strong>3</strong> roller å teste
              </li>
              <li>
                <strong>1</strong> felles læringsløp
              </li>
            </ul>
          </div>

          <SportsMorph />
        </section>

        <section
          aria-labelledby="roller-tittel"
          className={styles.roles}
          id="roller"
          tabIndex={-1}
        >
          <div className={styles.sectionHead}>
            <div>
              <p className="nivaa-eyebrow">Demo-roller</p>
              <h2 id="roller-tittel">Velg rollen du vil teste</h2>
            </div>
            <p>
              Alt du gjør skjer i et fiktivt demomiljø. Du kan bytte rolle når
              som helst.
            </p>
          </div>

          <nav aria-label="Demo-roller">
            <ul className={styles.roleGrid}>
              {roles.map((role) => (
                <li className={styles.roleCard} key={role.title}>
                  <span aria-hidden="true" className={styles.roleIcon}>
                    <svg viewBox="0 0 24 24">{role.icon}</svg>
                  </span>
                  <h3>{role.title}</h3>
                  <p className={styles.rolePersona}>{role.persona}</p>
                  <p>{role.description}</p>
                  {/* Lenken er bare handlingen; ::after strekker treffflaten
                      over hele kortet, så beskrivelsen slipper å leses opp
                      på nytt ved hvert tabstopp. */}
                  <Link className={styles.roleGo} href={role.href}>
                    {role.cta} <span aria-hidden="true">→</span>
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
