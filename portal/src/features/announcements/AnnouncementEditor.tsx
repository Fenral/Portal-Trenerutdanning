import {
  createAnnouncementAction,
  deleteAnnouncementAction,
  togglePinAction,
  updateAnnouncementAction,
} from "./actions";
import {
  type Announcement,
  type AnnouncementInputError,
  INPUT_ERROR_TEXT,
  isOnHome,
  SHARED_SENDER,
} from "./announcements";
import { PinIcon } from "./PinIcon";

import styles from "./Announcements.module.css";

const DATE = new Intl.DateTimeFormat("nb-NO", {
  day: "numeric",
  month: "short",
  timeZone: "Europe/Oslo",
});

const NOTICE: Record<string, { text: string; ok: boolean }> = {
  posted: { text: "Beskjeden er lagt ut på tavla.", ok: true },
  "posted-email": {
    text: "Beskjeden er lagt ut på tavla og sendes på e-post.",
    ok: true,
  },
  updated: { text: "Endringen er lagret.", ok: true },
  pinned: { text: "Beskjeden er festet øverst på Hjem.", ok: true },
  unpinned: { text: "Beskjeden er ikke lenger festet.", ok: true },
  deleted: { text: "Beskjeden er fjernet.", ok: true },
  "save-error": {
    text: "Beskjeden kunne ikke lagres. Prøv igjen, eller kontakt administrator.",
    ok: false,
  },
  forbidden: {
    text: "Du har ikke tilgang til tavla på dette kurset.",
    ok: false,
  },
};

function Fields({
  item,
  idPrefix,
}: Readonly<{ item?: Announcement; idPrefix: string }>) {
  return (
    <>
      <label htmlFor={`${idPrefix}-title`}>
        Tittel
        <input
          defaultValue={item?.title}
          id={`${idPrefix}-title`}
          maxLength={120}
          name="title"
          required
        />
      </label>
      <label htmlFor={`${idPrefix}-body`}>
        Tekst
        <textarea
          defaultValue={item?.body}
          id={`${idPrefix}-body`}
          maxLength={4000}
          name="body"
          rows={4}
        />
      </label>
      <details className={styles.more} open={Boolean(item)}>
        <summary>Flere valg</summary>
        <div className={styles.fieldRow}>
          <label htmlFor={`${idPrefix}-until`}>
            Vises til og med
            <input
              defaultValue={item?.visibleUntil ?? ""}
              id={`${idPrefix}-until`}
              name="visibleUntil"
              type="date"
            />
          </label>
          <label htmlFor={`${idPrefix}-link`}>
            Lenke
            <input
              defaultValue={item?.linkUrl ?? ""}
              id={`${idPrefix}-link`}
              inputMode="url"
              name="linkUrl"
              pattern="https://.+"
              placeholder="https://"
              type="url"
            />
          </label>
        </div>
        <label className={styles.check} htmlFor={`${idPrefix}-pinned`}>
          <input
            defaultChecked={item?.pinned}
            id={`${idPrefix}-pinned`}
            name="pinned"
            type="checkbox"
          />
          Fest øverst
        </label>
      </details>
    </>
  );
}

/**
 * Tavla for den som skriver: ny beskjed til venstre, det som er lagt ut til
 * høyre med feste, endre og fjern. Brukes av kurslærer og administrator.
 */
export function AnnouncementEditor({
  announcements,
  contactInfo,
  courseRunId,
  notice,
  returnPath,
  roleLabel,
}: Readonly<{
  announcements: readonly Announcement[];
  /** Forslag i Kontaktinfo-feltet, som bare kurslæreren har. */
  contactInfo?: string;
  courseRunId: string;
  notice?: string;
  returnPath: string;
  roleLabel: "teacher" | "admin";
}>) {
  const now = new Date();
  const message = notice
    ? (NOTICE[notice] ??
      (notice in INPUT_ERROR_TEXT
        ? {
            text: INPUT_ERROR_TEXT[notice as AnnouncementInputError],
            ok: false,
          }
        : null))
    : null;
  const hidden = (
    <>
      <input name="courseRunId" type="hidden" value={courseRunId} />
      <input name="returnPath" type="hidden" value={returnPath} />
    </>
  );

  return (
    <div className={styles.editor}>
      {message ? (
        <p
          className={styles.notice}
          data-ok={message.ok || undefined}
          role={message.ok ? "status" : "alert"}
        >
          {message.text}
        </p>
      ) : null}

      <form action={createAnnouncementAction} className={styles.compose}>
        <h2>Ny beskjed</h2>
        {hidden}
        <input name="roleLabel" type="hidden" value={roleLabel} />
        <Fields idPrefix="new" />
        {roleLabel === "teacher" ? (
          <label htmlFor="new-contact">
            Kontaktinfo
            <input
              aria-describedby="new-contact-help"
              defaultValue={contactInfo}
              id="new-contact"
              maxLength={200}
              minLength={3}
              name="contactInfo"
              required
            />
            <small id="new-contact-help">
              Står i e-posten til deltakerne, som ikke kan besvares.
            </small>
          </label>
        ) : null}
        <fieldset className={styles.sender}>
          <legend>Avsender</legend>
          <label className={styles.check} htmlFor="new-sender-shared">
            <input
              defaultChecked
              id="new-sender-shared"
              name="sender"
              type="radio"
              value="shared"
            />
            {SHARED_SENDER}
          </label>
          <label className={styles.check} htmlFor="new-sender-personal">
            <input
              id="new-sender-personal"
              name="sender"
              type="radio"
              value="personal"
            />
            Mitt navn
          </label>
        </fieldset>
        <div>
          <button className="nivaa-button nivaa-button--primary" type="submit">
            Legg ut
          </button>
        </div>
      </form>

      <section aria-labelledby="posted-title" className={styles.posted}>
        <h2 id="posted-title">
          På tavla <span>{announcements.length}</span>
        </h2>
        {announcements.length === 0 ? (
          <p className={styles.empty}>Ingen beskjeder ennå.</p>
        ) : (
          <ul className={styles.postedList} role="list">
            {announcements.map((item) => {
              const onHome = isOnHome(item, now);
              return (
                <li id={item.id} key={item.id}>
                  <div className={styles.postedHead}>
                    <div className={styles.postedCopy}>
                      <strong>
                        {item.pinned ? (
                          <PinIcon className={styles.pinMark} />
                        ) : null}
                        {item.title}
                      </strong>
                      <small>
                        {item.authorName} ·{" "}
                        {DATE.format(new Date(item.createdAt))}
                        {!onHome ? " · Skjult" : ""}
                      </small>
                    </div>
                    <form action={togglePinAction}>
                      {hidden}
                      <input name="id" type="hidden" value={item.id} />
                      <input
                        name="pin"
                        type="hidden"
                        value={item.pinned ? "false" : "true"}
                      />
                      <button
                        className="nivaa-button nivaa-button--quiet"
                        type="submit"
                      >
                        {item.pinned ? "Løsne" : "Fest"}
                      </button>
                    </form>
                  </div>
                  <details className={styles.more}>
                    <summary>
                      Endre<span className="nivaa-sr-only"> {item.title}</span>
                    </summary>
                    <form
                      action={updateAnnouncementAction}
                      className={styles.compose}
                    >
                      {hidden}
                      <input name="id" type="hidden" value={item.id} />
                      <Fields idPrefix={`edit-${item.id}`} item={item} />
                      <div>
                        <button
                          className="nivaa-button nivaa-button--secondary"
                          type="submit"
                        >
                          Lagre
                        </button>
                      </div>
                    </form>
                    <form
                      action={deleteAnnouncementAction}
                      className={styles.remove}
                    >
                      {hidden}
                      <input name="id" type="hidden" value={item.id} />
                      <p>Kan ikke angres.</p>
                      <button
                        className="nivaa-button nivaa-button--quiet"
                        type="submit"
                      >
                        Fjern
                      </button>
                    </form>
                  </details>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
