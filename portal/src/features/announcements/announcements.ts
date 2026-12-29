/**
 * Tavla: beskjeder til ett kurs, fra Trenerutdanningen eller en kurslærer.
 *
 * Rene regler uten database, så de kan testes alene. Lesing og skriving ligger
 * i data.ts og actions.ts.
 */

export type Announcement = Readonly<{
  id: string;
  courseRunId: string;
  authorName: string;
  title: string;
  body: string;
  linkUrl: string | null;
  pinned: boolean;
  /** Siste dag på Hjem (YYYY-MM-DD), eller null = til den fjernes. */
  visibleUntil: string | null;
  createdAt: string;
}>;

/**
 * Avsenderen deltakerne ser når beskjeden ikke skal stå på en person. Er
 * standard når kurslærer eller administrator legger ut noe på tavla.
 */
export const SHARED_SENDER = "Trenerutdanningen";

export type SenderChoice = "shared" | "personal";

/** Navnet som lagres på beskjeden: fellesavsender, eller personen med rolle. */
export function senderName(
  choice: string,
  displayName: string,
  roleLabel: string,
): string {
  return choice === "personal"
    ? `${displayName} (${roleLabel})`
    : SHARED_SENDER;
}

/** Hvor mange beskjeder kortet på Hjem viser. */
export const HOME_BOARD_LIMIT = 3;

const OSLO_DATE = new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Oslo" });

/** Dagens dato i norsk tid som YYYY-MM-DD. */
export function osloToday(now: Date): string {
  return OSLO_DATE.format(now);
}

/** Om beskjeden fortsatt skal vises på Hjem (siste dag er inkludert). */
export function isOnHome(announcement: Announcement, now: Date): boolean {
  return (
    announcement.visibleUntil === null ||
    announcement.visibleUntil >= osloToday(now)
  );
}

/**
 * Det Hjem viser: den festede beskjeden som stripe, og de nyeste andre i
 * kortet. Den festede gjentas ikke i kortet.
 */
export function homeBoard(
  announcements: readonly Announcement[],
  now: Date,
  limit: number = HOME_BOARD_LIMIT,
): Readonly<{
  pinned: Announcement | null;
  latest: readonly Announcement[];
  total: number;
}> {
  const onHome = announcements.filter((item) => isOnHome(item, now));
  const pinned = onHome.find((item) => item.pinned) ?? null;
  const latest = onHome
    .filter((item) => item !== pinned)
    .sort((left, right) => right.createdAt.localeCompare(left.createdAt))
    .slice(0, limit);
  return { pinned, latest, total: announcements.length };
}

/** En beskjed er «ny» de første tre dagene. */
export function isRecent(announcement: Announcement, now: Date): boolean {
  return (
    now.getTime() - new Date(announcement.createdAt).getTime() <
    3 * 24 * 60 * 60 * 1000
  );
}

export type AnnouncementInput = Readonly<{
  title: string;
  body: string;
  linkUrl: string | null;
  pinned: boolean;
  visibleUntil: string | null;
}>;

/** Samme grenser som databasen. Står i e-posten, som ikke kan besvares. */
export function parseContactInfo(value: string): string | null {
  const contact = value.trim();
  return contact.length >= 3 && contact.length <= 200 ? contact : null;
}

export type AnnouncementInputError =
  | "title-missing"
  | "title-too-long"
  | "body-too-long"
  | "link-invalid"
  | "date-invalid"
  | "contact-missing";

/** Leser og sjekker skjemaet. Samme grenser som databasen. */
export function parseAnnouncementInput(
  fields: Readonly<Record<string, string | undefined>>,
):
  | { ok: true; value: AnnouncementInput }
  | { ok: false; error: AnnouncementInputError } {
  const title = (fields.title ?? "").trim();
  const body = (fields.body ?? "").trim();
  const link = (fields.linkUrl ?? "").trim();
  const until = (fields.visibleUntil ?? "").trim();

  if (!title) return { ok: false, error: "title-missing" };
  if (title.length > 120) return { ok: false, error: "title-too-long" };
  if (body.length > 4000) return { ok: false, error: "body-too-long" };
  if (link && !/^https:\/\/\S+$/.test(link)) {
    return { ok: false, error: "link-invalid" };
  }
  if (until && !/^\d{4}-\d{2}-\d{2}$/.test(until)) {
    return { ok: false, error: "date-invalid" };
  }

  return {
    ok: true,
    value: {
      title,
      body,
      linkUrl: link || null,
      pinned: fields.pinned === "on",
      visibleUntil: until || null,
    },
  };
}

export const INPUT_ERROR_TEXT: Record<AnnouncementInputError, string> = {
  "title-missing": "Skriv en tittel.",
  "title-too-long": "Tittelen kan være på høyst 120 tegn.",
  "body-too-long": "Teksten kan være på høyst 4000 tegn.",
  "link-invalid": "Lenken må begynne med https://.",
  "date-invalid": "Velg en gyldig dato.",
  "contact-missing": "Skriv hvordan deltakerne når deg, høyst 200 tegn.",
};
