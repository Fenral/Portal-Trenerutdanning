import type { CourseSessionInfo } from "@/features/learning/course-timeline-data";
import type {
  StudyTrackView,
  TrackFlag,
} from "@/features/learning/study-track";
import type { StudentLearningPathView } from "@/features/learning/student-learning-data";
import { themeHref } from "@/features/learning/activity-links";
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

const DAY_MS = 24 * 60 * 60 * 1000;

export type UrgentItem = Readonly<{
  id: string;
  title: string;
  /** «Arbeidskrav», «Praksis» osv. */
  kindLabel: string;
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
  steps: Readonly<{ done: number; total: number }>;
  assignments: Readonly<{ done: number; total: number }>;
  /** «12 t ført av 45» — null når kurset ikke har praksis med timekrav. */
  practice: Readonly<{
    logged: string;
    required: string;
    done: boolean;
  }> | null;
}>;

export type StudentDashboardView = Readonly<{
  urgent: readonly UrgentItem[];
  /** Levert og venter på kurslæreren; vises som en rolig linje under Haster. */
  awaitingReview: number;
  nextSession: NextSession | null;
  stats: DashboardStats;
}>;

const KIND_LABEL: Record<TrackFlag["kind"], string> = {
  deadline: "Arbeidskrav",
  practice: "Praksis",
  milestone: "Prøve",
  completion: "Pensum",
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

export function buildStats(
  learningPath: StudentLearningPathView,
): DashboardStats {
  const assignments = learningPath.activities.filter(
    (activity) => activity.activityType === "assignment" && activity.required,
  );
  const practiceTotal = learningPath.activities
    .flatMap((activity) => activity.practiceRequirements ?? [])
    .find((tick) => tick.kind === "total");

  return {
    steps: {
      done: learningPath.completedRequiredCount,
      total: learningPath.totalRequiredCount,
    },
    assignments: {
      done: assignments.filter((activity) => activity.completed).length,
      total: assignments.length,
    },
    practice: practiceTotal
      ? {
          // Tick-teksten er «12 t ført» og «45 timer totalt».
          logged: (practiceTotal.note ?? "0 t ført").replace(/ ført$/, ""),
          required: practiceTotal.title.replace(/ timer totalt$/, " t"),
          done: practiceTotal.done,
        }
      : null,
  };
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
    urgent: buildUrgent(input.track, input.now),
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
