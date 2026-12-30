import Link from "next/link";

import { Progress } from "@/components/ui/Progress";
import { Status } from "@/components/ui/Status";

import styles from "./MyCourses.module.css";
import {
  COURSE_SUPPORT_EMAIL,
  MY_COURSES_PATH,
  type MyCourseCard,
  type MyCourseEvent,
} from "./my-courses";
import type { PendingCourse } from "./my-courses-data";
import { DEADLINE_STATUS_LABEL } from "@/features/learning/deadline-status";
import { requirementProgressLabel } from "@/features/learning/progress";

/**
 * ÉN formulering for en passert frist, den samme som Hjem og Innleveringer
 * bruker (deadlineStatus): «Utløpt», i feilfarge.
 */
const DEADLINE_PASSED = DEADLINE_STATUS_LABEL.overdue;

function CalendarIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 16 16">
      <rect height="11" rx="2" width="12" x="2" y="3" />
      <path d="M2 6.5h12M5.5 1.5v3M10.5 1.5v3" />
    </svg>
  );
}

function DeadlineIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 16 16">
      <circle cx="8" cy="8" r="6" />
      <path d="M8 4.5V8l2.25 1.5" />
    </svg>
  );
}

function InfoIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 16 16">
      <circle cx="8" cy="8" r="6.25" />
      <path d="M8 7.5v3.25M8 5.25h.01" />
    </svg>
  );
}

/** Ordene for hendelsen. Symbol + tekst bærer betydningen, aldri farge alene. */
function eventLead(event: MyCourseEvent): string {
  if (event.kind === "session") {
    return event.urgency === "ongoing" ? "Samlingen pågår nå" : "Neste samling";
  }
  return event.urgency === "overdue"
    ? `${DEADLINE_PASSED} frist`
    : "Neste frist";
}

function eventTone(event: MyCourseEvent): "error" | "warning" | "neutral" {
  if (event.urgency === "overdue") return "error";
  return event.urgency === "upcoming" ? "neutral" : "warning";
}

function UrgencyBadge({ event }: Readonly<{ event: MyCourseEvent }>) {
  if (event.urgency === "ongoing") {
    return <Status tone="info">Pågår nå</Status>;
  }
  if (event.urgency === "overdue") {
    // Samlinger kan ikke være «forfalt»: de faller bort når de er over, og
    // pågår ellers. Derfor gjelder denne grenen kun frister.
    return <Status tone="error">{DEADLINE_PASSED}</Status>;
  }
  if (event.urgency === "soon") {
    return (
      <Status tone="warning">
        {event.kind === "deadline"
          ? DEADLINE_STATUS_LABEL.soon
          : "Samling denne uka"}
      </Status>
    );
  }
  return null;
}

function ActiveCourse({
  card,
  actionLabel,
  only,
}: Readonly<{
  card: MyCourseCard;
  actionLabel: string;
  /** Bare ett kurs: da er dette sidens hovedknapp. */
  only: boolean;
}>) {
  return (
    <article className={`nivaa-card nivaa-card--interactive ${styles.card}`}>
      <div className={styles.main}>
        <div className={styles.badges}>
          <Status tone="neutral">{card.levelLabel}</Status>
          {card.nextEvent ? <UrgencyBadge event={card.nextEvent} /> : null}
        </div>
        <h2 className={styles.title}>{card.title}</h2>
        <p className={styles.meta}>{card.meta}</p>

        {card.nextEvent ? (
          <p className={styles.event} data-tone={eventTone(card.nextEvent)}>
            {card.nextEvent.kind === "session" ? (
              <CalendarIcon />
            ) : (
              <DeadlineIcon />
            )}
            <span>
              <strong>{eventLead(card.nextEvent)}:</strong>{" "}
              {card.nextEvent.title}
            </span>
            <time dateTime={card.nextEvent.isoDate}>
              {card.nextEvent.dateLabel}
            </time>
          </p>
        ) : null}

        <div className={styles.progress}>
          <Progress
            ariaLabel={`Progresjon i ${card.title}`}
            label={requirementProgressLabel(
              card.progress.completedCount,
              card.progress.totalCount,
            )}
            value={card.progress.percentage}
          />
        </div>
      </div>

      <div>
        {/* Flere kort har samme synlige etikett; aria-label skiller dem uten
            å bryte «label in name» (den synlige teksten står først). */}
        <Link
          aria-label={`${actionLabel} i ${card.title}`}
          className={`nivaa-button ${only ? "nivaa-button--primary" : "nivaa-button--secondary"}`}
          href={card.href}
        >
          {actionLabel}
        </Link>
      </div>
    </article>
  );
}

function CompletedCourse({ card }: Readonly<{ card: MyCourseCard }>) {
  return (
    <article className={`nivaa-card ${styles.card}`} data-completed="true">
      <div className={styles.main}>
        <div className={styles.badges}>
          <Status tone="success">Fullført</Status>
          <Status tone="neutral">{card.levelLabel}</Status>
        </div>
        <h2 className={styles.title}>{card.title}</h2>
        <p className={styles.meta}>
          {card.diploma
            ? `Fullført ${card.diploma.completedOnLabel} · Diplomnr. ${card.diploma.certificateNumber}`
            : "Kurset er fullført. Diplomet kommer når alle krav er registrert."}
        </p>
      </div>
      <div>
        {card.diploma ? (
          <Link
            aria-label={`Se diplomet for ${card.title}`}
            className={styles.diplomaLink}
            href={card.diploma.href}
          >
            <svg aria-hidden="true" viewBox="0 0 16 16">
              <path d="M8 2.5v7M5 6.5l3 3 3-3M2.5 13h11" />
            </svg>
            Se diplomet
          </Link>
        ) : (
          <Link
            aria-label={`Åpne kurset ${card.title}`}
            className={styles.diplomaLink}
            href={card.href}
          >
            Åpne kurset
          </Link>
        )}
      </div>
    </article>
  );
}

function EmptyState({
  pending,
}: Readonly<{ pending: readonly PendingCourse[] }>) {
  const withdrawn = pending.filter((course) => course.status === "withdrawn");
  const invited = pending.filter((course) => course.status === "invited");

  return (
    <div className={`nivaa-card ${styles.empty}`}>
      <span aria-hidden="true" className={styles.emptyIcon}>
        <svg viewBox="0 0 24 24">
          <path d="M12 3.5 3.5 8l8.5 4.5L20.5 8 12 3.5Z" />
          <path d="M6.5 10v4.5c0 1.2 2.5 2.5 5.5 2.5s5.5-1.3 5.5-2.5V10" />
        </svg>
      </span>

      {withdrawn.length > 0 ? (
        <>
          {/* Å be en uttrukket deltaker «vente på opptaket» er usant: det
              kommer ikke. Begrunnelsen som ble skrevet ved uttrekkingen vises
              her, ikke bare i basen. */}
          <h2>Du er ikke lenger deltaker på kurset</h2>
          <p>
            Du har blitt meldt ut av{" "}
            {withdrawn.map((course) => course.title).join(", ")}, så innholdet
            er ikke lenger tilgjengelig for deg.
          </p>
          <ul className={styles.pendingList} role="list">
            {withdrawn.map((course) => (
              <li key={course.courseRunId}>
                <Status tone="warning">Meldt ut</Status>
                <span>
                  <strong>{course.title}</strong>
                  {course.statusReason ? <em>{course.statusReason}</em> : null}
                </span>
              </li>
            ))}
          </ul>
        </>
      ) : invited.length > 0 ? (
        <>
          <h2>Opptaket ditt er ikke bekreftet ennå</h2>
          <p>
            Du er registrert på{" "}
            {invited.map((course) => course.title).join(", ")}, men opptaket er
            ikke bekreftet. Innholdet åpnes når opptaket er bekreftet.
          </p>
          <ul className={styles.pendingList} role="list">
            {invited.map((course) => (
              <li key={course.courseRunId}>
                <Status tone="info">Invitert</Status>
                <span>
                  <strong>{course.title}</strong>
                  {course.statusReason ? <em>{course.statusReason}</em> : null}
                </span>
              </li>
            ))}
          </ul>
        </>
      ) : (
        <>
          <h2>Du er ikke tatt opp på noe kurs ennå</h2>
          <p>
            Du må være meldt inn på et kurs før innholdet vises her. Kontoen din
            er klar, så du trenger ikke registrere deg på nytt.
          </p>
          <ol className={styles.steps} role="list">
            <li>
              <span aria-hidden="true">1</span>
              <span>
                <strong>Opptak bekreftes</strong> av forbundet ditt etter at
                søknaden er behandlet.
              </span>
            </li>
            <li>
              <span aria-hidden="true">2</span>
              <span>
                <strong>Forbundet melder deg inn</strong> på kurset — du trenger
                ikke gjøre noe selv.
              </span>
            </li>
            <li>
              <span aria-hidden="true">3</span>
              <span>
                {/* STU-05: e-postutsendelse er ikke i drift. Da må teksten si
                    det motsatte av det den normale forventningen er, ellers
                    sitter studenten og venter på en beskjed som aldri kommer. */}
                <strong>Se innom denne siden</strong> — vi sender ingen e-post
                når kurset er klart.
              </span>
            </li>
          </ol>
        </>
      )}

      <p className={styles.contact}>
        Stemmer ikke dette? Kontakt{" "}
        <a href={`mailto:${COURSE_SUPPORT_EMAIL}`}>{COURSE_SUPPORT_EMAIL}</a>.
      </p>
    </div>
  );
}

/**
 * Studenten er tatt opp, men kullet har ennå ikke et publisert læringsløp.
 * «Fortsett» fra kursvelgeren må da lande på en forklaring, ikke på 404.
 */
export function CourseNotPublished({
  courseTitle,
}: Readonly<{ courseTitle: string }>) {
  return (
    <main className={styles.page} id="main-content" tabIndex={-1}>
      <header className={styles.hero}>
        <p className="nivaa-eyebrow">{courseTitle}</p>
        <h1>Innholdet er ikke publisert ennå</h1>
        <p>
          Du er tatt opp på kurset, men læringsløpet er ikke publisert for
          kullet ditt. Samlinger og frister gjelder som avtalt.
        </p>
      </header>
      <div className={`nivaa-card ${styles.empty}`}>
        <Status tone="info">Venter på publisering</Status>
        <p className={styles.contact}>
          Læringsløpet dukker opp her av seg selv. Er noe galt, kontakt{" "}
          <a href={`mailto:${COURSE_SUPPORT_EMAIL}`}>{COURSE_SUPPORT_EMAIL}</a>.
        </p>
      </div>
      <p className={styles.contact}>
        <Link className="nivaa-text-link" href={MY_COURSES_PATH}>
          Mine kurs
        </Link>
      </p>
    </main>
  );
}

function leadText(activeCount: number, completedCount: number): string {
  if (activeCount > 1) {
    return `Du er tatt opp på ${activeCount} kurs. Velg hvilket du vil fortsette i — du kan bytte når som helst fra menyen.`;
  }
  if (activeCount === 1) {
    return "Du har ett aktivt kurs. Du kommer normalt rett inn i det når du logger inn.";
  }
  if (completedCount > 0) {
    return "Du har ingen aktive kurs nå. De fullførte ligger under, med diplomene dine.";
  }
  return "Her ligger kursene dine.";
}

export function MyCourses({
  cards,
  firstName,
  pending = [],
}: Readonly<{
  cards: readonly MyCourseCard[];
  firstName: string;
  pending?: readonly PendingCourse[];
}>) {
  const active = cards.filter((card) => card.status === "active");
  const completed = cards.filter((card) => card.status === "completed");

  return (
    <main className={styles.page} id="main-content" tabIndex={-1}>
      <header className={styles.hero}>
        {/* Overskriften navngir siden, ikke leseren: en hilsen som <h1> lar
            en skjermleserbruker høre «Hei, Petter» uten å få vite hvor hun er
            (WCAG 2.4.6). Hilsenen står først i ingressen i stedet. */}
        <h1>Mine kurs</h1>
        <p>
          Hei, {firstName}. {leadText(active.length, completed.length)}
        </p>
      </header>

      {active.length === 0 && completed.length === 0 ? (
        <EmptyState pending={pending} />
      ) : null}

      {active.length > 0 ? (
        <div className={styles.list}>
          {active.map((card) => (
            <ActiveCourse
              actionLabel="Fortsett"
              card={card}
              key={card.courseRunId}
              only={active.length === 1}
            />
          ))}

          {active.length === 1 ? (
            <p className={styles.callout}>
              <InfoIcon />
              <span>
                Med bare ett aktivt kurs sendes du rett inn i kurset når du
                logger inn. Denne siden vises når du åpner «Mine kurs» fra
                menyen.
              </span>
            </p>
          ) : null}
        </div>
      ) : null}

      {completed.length > 0 ? (
        <>
          <div className={styles.divider}>
            <span className="nivaa-eyebrow">Fullførte kurs</span>
          </div>
          <div className={styles.list}>
            {completed.map((card) => (
              <CompletedCourse card={card} key={card.courseRunId} />
            ))}
          </div>
        </>
      ) : null}
    </main>
  );
}
