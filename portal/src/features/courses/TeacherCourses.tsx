import Link from "next/link";

import { Status } from "@/components/ui/Status";
import { withTeacherScope } from "@/features/access/teacher-scope";

import styles from "./MyCourses.module.css";
import type { TeacherCourseCard } from "./teacher-courses";

export function TeacherCourses({
  cards,
}: Readonly<{
  cards: readonly TeacherCourseCard[];
}>) {
  return (
    <main className={styles.page} id="main-content" tabIndex={-1}>
      <header className={styles.hero}>
        <p className="nivaa-eyebrow">Mine kurs</p>
        <h1>Kurs</h1>
      </header>

      {cards.length === 0 ? (
        <p className={styles.empty}>Ingen kurs ennå.</p>
      ) : null}

      {cards.length > 0 ? (
        <div className={styles.list}>
          {cards.map((card) => (
            <article
              className={`nivaa-card nivaa-card--interactive ${styles.card}`}
              key={card.courseRunId}
            >
              <div className={styles.main}>
                <div className={styles.badges}>
                  {card.selected ? <Status tone="info">Valgt</Status> : null}
                </div>
                <h2 className={styles.title}>{card.title}</h2>

                {card.nextEvent ? (
                  <p className={styles.event}>
                    <svg aria-hidden="true" viewBox="0 0 16 16">
                      <rect height="11" rx="2" width="12" x="2" y="3" />
                      <path d="M2 6.5h12M5.5 1.5v3M10.5 1.5v3" />
                    </svg>
                    <span>{card.nextEvent.title}</span>
                    <time dateTime={card.nextEvent.isoDate}>
                      {card.nextEvent.dateLabel}
                    </time>
                  </p>
                ) : null}
              </div>

              <div>
                <Link
                  aria-label={`${card.selected ? "Åpne kurset" : "Bytt til dette kurset"}: ${card.title}`}
                  className={`nivaa-button nivaa-button--${card.selected ? "secondary" : "primary"}`}
                  href={withTeacherScope("/teacher", card.courseRunId)}
                >
                  {card.selected ? "Åpne" : "Velg"}
                </Link>
              </div>
            </article>
          ))}
        </div>
      ) : null}
    </main>
  );
}
