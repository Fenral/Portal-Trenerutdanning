import { Status } from "@/components/ui/Status";

import styles from "./MyCourses.module.css";
import type { TeacherCourseCard } from "./teacher-courses";

export function TeacherCourses({
  cards,
  selectAction,
}: Readonly<{
  cards: readonly TeacherCourseCard[];
  selectAction: (formData: FormData) => Promise<void>;
}>) {
  const single = cards.length === 1;

  return (
    <main className={styles.page} id="main-content" tabIndex={-1}>
      <header className={styles.hero}>
        <p className="nivaa-eyebrow">Mine kurs</p>
        <h1>Kursene dine</h1>
        <p>
          {single
            ? "Du er lærer på ett kurs. Lærerflatene viser det hele tiden."
            : `Du er lærer på ${cards.length} kursgjennomføringer. Velg hvilken lærerflatene skal vise — du kan bytte når som helst herfra.`}
        </p>
      </header>

      {cards.length === 0 ? (
        <div className={`nivaa-card ${styles.empty}`}>
          <h2>Ingen kursgjennomføringer er knyttet til deg</h2>
          <p>
            Lærerrollen din er registrert, men den er ikke koblet til en
            kursgjennomføring ennå. Administrator kobler deg til kurset.
          </p>
        </div>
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
                  <Status tone="neutral">{card.levelLabel}</Status>
                  {card.selected ? <Status tone="info">Vises nå</Status> : null}
                </div>
                <h2 className={styles.title}>{card.title}</h2>
                <p className={styles.meta}>{card.meta}</p>
                {card.nextEvent ? (
                  <p className={styles.event}>
                    <svg aria-hidden="true" viewBox="0 0 16 16">
                      <rect height="11" rx="2" width="12" x="2" y="3" />
                      <path d="M2 6.5h12M5.5 1.5v3M10.5 1.5v3" />
                    </svg>
                    <span>
                      <strong>Neste samling:</strong> {card.nextEvent.title}
                    </span>
                    <time dateTime={card.nextEvent.isoDate}>
                      {card.nextEvent.dateLabel}
                    </time>
                  </p>
                ) : null}
              </div>

              <div>
                <form action={selectAction}>
                  <input
                    name="courseRunId"
                    type="hidden"
                    value={card.courseRunId}
                  />
                  <button
                    aria-label={`${card.selected ? "Åpne kurset" : "Bytt til dette kurset"}: ${card.title}`}
                    className={`nivaa-button nivaa-button--${card.selected ? "secondary" : "primary"}`}
                    type="submit"
                  >
                    {card.selected ? "Åpne kurset" : "Bytt til dette kurset"}
                  </button>
                </form>
              </div>
            </article>
          ))}
        </div>
      ) : null}
    </main>
  );
}
