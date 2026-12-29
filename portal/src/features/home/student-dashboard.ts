import {
  type Announcement,
  isRecent,
} from "@/features/announcements/announcements";
import type { CourseSessionInfo } from "@/features/learning/course-timeline-data";
import type {
  StudyTrackView,
  TrackFlag,
} from "@/features/learning/study-track";
import type { StudentLearningPathView } from "@/features/learning/student-learning-data";
import { themeHref } from "@/features/learning/activity-links";
import { pensumView } from "@/features/learning/pensum";
import { sessionPageHref } from "@/features/learning/session-pages";
import { deadlineStatus } from "@/features/learning/deadline-status";

/**
 * Hjem for deltakeren: «hva bør jeg gjøre nå?» for kurset som er valgt.
 *
 * Sivert 17.12.2026: Hjem skal være et dashbord med frister som haster,
 * neste samling og forslag til hva som er neste steg i læringsløpet — ikke
 * en kopi av Studieløpet (tidslinja) eller Pensum (temalista). Kursvalget
 * ligger et nivå over, i «Mine kurs».
 */

/** Hvor langt fram «haster» ser. */
export const URGENT_WINDOW_DAYS = 14;

/**
 * Hvor mye Hjem viser før resten legges bak «Se alle» (Sivert 20.12, ut fra
 * designresearchen: høy tetthet gir lengre søketid, og nye brukere trenger
 * mindre informasjon og mer veiledning).
 */
export const HOME_LIMITS = Object.freeze({
  /** Frister i Haster: den viktigste stort, så to til i kompakte rader. */
  urgent: 3,
  /** Temaer under «Les før samlingen». */
  themes: 3,
  /** Beskjeder og varsler til sammen i «Nytt». */
  news: 3,
});

const DAY_MS = 24 * 60 * 60 * 1000;

export type UrgentItem = Readonly<{
  id: string;
  title: string;
  /** «Arbeidskrav», «Praksis» osv. */
  kindLabel: string;
  /** Teksten på hovedknappen når fristen er den viktigste på Hjem. */
  actionLabel: string;
  dateLabel: string;
  href: string;
  /** Fristen er passert, eller arbeidet må leveres på nytt etter fristen. */
  overdue: boolean;
  /** Må leveres på nytt etter vurdering. */
  revision: boolean;
  /** Hele dager til fristen; negativt når den er passert. */
  daysLeft: number;
}>;

export type SessionTheme = Readonly<{
  id: string;
  title: string;
  done: boolean;
  href: string;
}>;

export type NextSession = Readonly<{
  id: string;
  number: number;
  title: string;
  scheduleLabel: string;
  locationText: string | null;
  daysUntil: number;
  href: string;
  /** Temaene som skal være lest før denne samlingen. */
  themes: readonly SessionTheme[];
}>;

export type DashboardStats = Readonly<{
  /** Andelen av pensum som er gjort, samme tall som på Pensum-siden. */
  pensum: Readonly<{ percentage: number; done: number; total: number }>;
  /** «12 t ført av 45» — null når kurset ikke har praksis med timekrav. */
  practice: Readonly<{
    logged: string;
    required: string;
    done: boolean;
    /** Andel ført, 0–1, for framdriftslinja. */
    fraction: number;
  }> | null;
}>;

/**
 * Kurset har ikke startet: første samling ligger fram i tid. Hjem bytter da
 * Haster ut med en nedtelling og det deltakeren bør gjøre før start (Sivert
 * 20.12.2026: demoen skal vise både før studiestart og midt i studiet).
 */
export type BeforeStart = Readonly<{
  daysUntil: number;
  /** «søndag 14. februar 2027». */
  dateLabel: string;
  /** «Samling 1». */
  sessionTitle: string;
  locationText: string | null;
}>;

export type StudentDashboardView = Readonly<{
  /** Satt når første samling ikke har vært ennå. */
  beforeStart: BeforeStart | null;
  urgent: readonly UrgentItem[];
  /** Den første fristen som kommer, også når den ikke haster. */
  nextDeadline: UrgentItem | null;
  /** Levert og venter på kurslæreren; vises som en rolig linje under Haster. */
  awaitingReview: number;
  nextSession: NextSession | null;
  stats: DashboardStats;
}>;

const KIND_LABEL: Record<TrackFlag["kind"], string> = {
  deadline: "Arbeidskrav",
  practice: "Praksis",
  milestone: "Prøve",
  completion: "Læringsløp",
};

const ACTION_LABEL: Record<TrackFlag["kind"], string> = {
  deadline: "Åpne arbeidskravet",
  practice: "Gå til praksis",
  milestone: "Ta prøven",
  completion: "Åpne",
};

function daysBetween(from: Date, to: Date): number {
  // Hele kalenderdager i norsk tid, ikke 24-timersbolker: en frist i morgen
  // kl. 09 skal være «i morgen» også kl. 22 i kveld.
  const day = (date: Date) => {
    const [year, month, dayOfMonth] = new Intl.DateTimeFormat("sv-SE", {
      timeZone: "Europe/Oslo",
    })
      .format(date)
      .split("-")
      .map(Number);
    return Date.UTC(year, month - 1, dayOfMonth);
  };
  return Math.round((day(to) - day(from)) / DAY_MS);
}

export function buildUrgent(
  track: StudyTrackView,
  now: Date,
  windowDays: number = URGENT_WINDOW_DAYS,
): readonly UrgentItem[] {
  const items: UrgentItem[] = [];
  for (const flag of track.flags) {
    if (!flag.dateIso) continue;
    // Ferdig, hos læreren eller strøket (må gjenåpnes av læreren) er ikke
    // noe deltakeren kan gjøre noe med nå.
    if (
      flag.state === "done" ||
      flag.state === "pending_review" ||
      flag.state === "failed"
    ) {
      continue;
    }
    const daysLeft = daysBetween(now, new Date(flag.dateIso));
    // Samme fristregel som resten av portalen (deadlineStatus).
    const overdue =
      flag.state === "overdue" ||
      deadlineStatus({ deadline: flag.dateIso, now }) === "overdue";
    if (!overdue && daysLeft > windowDays) continue;
    items.push({
      id: flag.id,
      title: flag.title,
      kindLabel: KIND_LABEL[flag.kind],
      actionLabel: ACTION_LABEL[flag.kind],
      dateLabel: flag.dateLabel,
      href: flag.href,
      overdue,
      revision: flag.state === "revision_required",
      daysLeft,
    });
  }
  // Utløpte først (eldste øverst), så det som forfaller snarest.
  return items.sort((left, right) => {
    if (left.overdue !== right.overdue) return left.overdue ? -1 : 1;
    return left.daysLeft - right.daysLeft;
  });
}

export function buildNextSession(
  learningPath: StudentLearningPathView,
  sessions: readonly CourseSessionInfo[],
  now: Date,
): NextSession | null {
  // Ungdomskjøringer teller ikke som samling N; samme regel som pensumruta.
  const regular = sessions.filter((session) => !session.isYouthDrive);
  const index = regular.findIndex(
    (session) =>
      session.startsAt !== undefined &&
      daysBetween(now, new Date(session.startsAt)) >= 0,
  );
  if (index === -1) return null;
  const session = regular[index];
  const number = index + 1;

  return {
    id: session.id,
    number,
    title: session.title,
    scheduleLabel: session.scheduleLabel,
    locationText: session.locationText,
    daysUntil: daysBetween(now, new Date(session.startsAt as string)),
    href: sessionPageHref(session.id, learningPath.courseRunId),
    themes: learningPath.modules
      .filter((module) => module.beforeSessionNumber === number)
      .map((module) => ({
        id: module.id,
        title: module.title,
        done:
          module.totalCount > 0 && module.completedCount >= module.totalCount,
        href: themeHref(learningPath.courseRunId, module.id),
      })),
  };
}

const START_DATE_FORMAT = new Intl.DateTimeFormat("nb-NO", {
  weekday: "long",
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: "Europe/Oslo",
});

export function buildBeforeStart(
  sessions: readonly CourseSessionInfo[],
  now: Date,
): BeforeStart | null {
  const first = sessions
    .filter((session) => !session.isYouthDrive && session.startsAt)
    .sort((left, right) =>
      (left.startsAt as string).localeCompare(right.startsAt as string),
    )[0];
  if (!first?.startsAt) return null;
  const startsAt = new Date(first.startsAt);
  const daysUntil = daysBetween(now, startsAt);
  if (daysUntil <= 0) return null;
  return {
    daysUntil,
    dateLabel: START_DATE_FORMAT.format(startsAt),
    sessionTitle: first.title,
    locationText: first.locationText,
  };
}

export function buildStats(
  learningPath: StudentLearningPathView,
): DashboardStats {
  const pensum = pensumView(learningPath);
  const practiceTotal = learningPath.activities
    .flatMap((activity) => activity.practiceRequirements ?? [])
    .find((tick) => tick.kind === "total");

  const logged = (practiceTotal?.note ?? "0 t ført").replace(/ ført$/, "");
  const required = (practiceTotal?.title ?? "").replace(/ timer totalt$/, " t");

  return {
    pensum: {
      percentage: pensum.percentage,
      done: pensum.completedCount,
      total: pensum.totalCount,
    },
    practice: practiceTotal
      ? {
          // Tick-teksten er «12 t ført» og «45 timer totalt».
          logged,
          required,
          done: practiceTotal.done,
          fraction: practiceTotal.done
            ? 1
            : fractionOf(hoursIn(logged), hoursIn(required)),
        }
      : null,
  };
}

/** «46,5 t» → 46,5. Ukjent tekst gir 0. */
function hoursIn(label: string): number {
  const match = /(\d+(?:[.,]\d+)?)/.exec(label);
  return match ? Number(match[1].replace(",", ".")) : 0;
}

/** Andel mellom 0 og 1; 0 når totalen mangler. */
export function fractionOf(done: number, total: number): number {
  if (!(total > 0)) return 0;
  return Math.min(1, Math.max(0, done / total));
}

export type HomeFeedItem = Readonly<{
  id: string;
  /** «Lise (kurslærer)» eller «Ny vurdering». */
  label: string;
  title: string;
  /** Utfallet eller «Ny», vist dempet. */
  detail: string | null;
  at: string;
  href: string;
}>;

/**
 * Tavle og Nytt for deg slått sammen til én rolig liste på Hjem: det nyeste
 * først, begrenset til `limit`. Resten ligger bak lenkene til Tavle og
 * Meldinger.
 */
export function buildHomeFeed(
  input: Readonly<{
    announcements: readonly Announcement[];
    notifications: readonly Readonly<{
      id: string;
      label: string;
      title: string;
      detail: string;
      at: string;
      href: string;
    }>[];
    boardHref: string;
    now: Date;
    limit?: number;
  }>,
): readonly HomeFeedItem[] {
  const items: HomeFeedItem[] = [
    ...input.announcements.map((item) => ({
      id: `beskjed-${item.id}`,
      label: item.authorName,
      title: item.title,
      detail: isRecent(item, input.now) ? "Ny" : null,
      at: item.createdAt,
      href: `${input.boardHref}#${item.id}`,
    })),
    ...input.notifications.map((item) => ({
      id: `varsel-${item.id}`,
      label: item.label,
      title: item.title,
      detail: item.detail,
      at: item.at,
      href: item.href,
    })),
  ];
  return items
    .sort((left, right) => right.at.localeCompare(left.at))
    .slice(0, input.limit ?? HOME_LIMITS.news);
}

export function buildStudentDashboard(
  input: Readonly<{
    learningPath: StudentLearningPathView;
    track: StudyTrackView;
    sessions: readonly CourseSessionInfo[];
    now: Date;
  }>,
): StudentDashboardView {
  return {
    beforeStart: buildBeforeStart(input.sessions, input.now),
    urgent: buildUrgent(input.track, input.now),
    nextDeadline: buildUrgent(input.track, input.now, Infinity)[0] ?? null,
    awaitingReview: input.track.flags
      .concat(input.track.undated)
      .filter((flag) => flag.state === "pending_review").length,
    nextSession: buildNextSession(
      input.learningPath,
      input.sessions,
      input.now,
    ),
    stats: buildStats(input.learningPath),
  };
}
