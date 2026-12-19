import { submissionOutcome } from "./submission-state";
import { sessionPageHref } from "./session-pages";

export type TimelineSessionInput = Readonly<{
  id: string;
  title: string;
  startsAt: Date;
  endsAt: Date;
}>;

/**
 * Et arbeidskrav i løpet: innlevering, praksis, quiz eller kunnskapsprøve.
 * `deadline: null` betyr «løpende krav uten dato» — det får ingen plass på
 * tidsaksen, men vises som egen gruppe slik at løpet fortsatt er komplett.
 */
export type TimelineDeadlineInput = Readonly<{
  activityId: string;
  title: string;
  deadline: Date | null;
  completed: boolean;
  /** Nyeste innsending for denne aktiviteten, hvis noen. */
  submissionState?:
    "none" | "submitted" | "revision_required" | "graded" | "approved";
  /** Overstyrer standardlenka til innleveringssiden. */
  href?: string;
}>;

export type TimelineEvent = Readonly<{
  id: string;
  kind: "session" | "deadline";
  title: string;
  dateLabel: string;
  href: string;
  state:
    | "done"
    | "pending_review"
    | "revision_required"
    | "failed"
    | "upcoming"
    | "overdue";
}>;

export type CourseTimelineView = Readonly<{
  events: readonly TimelineEvent[];
  /** Arbeidskrav uten frist — ekte del av løpet, men ikke på tidsaksen. */
  undated: readonly TimelineEvent[];
  /** Antall hendelser som ligger før «nå»; 0..events.length. */
  nowIndex: number;
  todayLabel: string;
}>;

const DAY_MONTH = new Intl.DateTimeFormat("nb-NO", {
  day: "numeric",
  month: "short",
  timeZone: "Europe/Oslo",
});

const DAY_ONLY = new Intl.DateTimeFormat("nb-NO", {
  day: "numeric",
  timeZone: "Europe/Oslo",
});

const MONTH_ONLY = new Intl.DateTimeFormat("nb-NO", {
  month: "short",
  timeZone: "Europe/Oslo",
});

const FULL_DATE = new Intl.DateTimeFormat("nb-NO", {
  day: "numeric",
  month: "long",
  timeZone: "Europe/Oslo",
});

const OSLO_YEAR = new Intl.DateTimeFormat("nb-NO", {
  year: "numeric",
  timeZone: "Europe/Oslo",
});

const WEEKDAY = new Intl.DateTimeFormat("nb-NO", {
  weekday: "short",
  timeZone: "Europe/Oslo",
});

const TIME = new Intl.DateTimeFormat("nb-NO", {
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "Europe/Oslo",
});

function stripTrailingDot(value: string): string {
  return value.replace(/\.$/, "");
}

function withYear(label: string, date: Date, referenceYear: string): string {
  const year = OSLO_YEAR.format(date);
  return year === referenceYear ? label : `${label} ${year}`;
}

export function sessionDateLabel(
  startsAt: Date,
  endsAt: Date,
  reference: Date = startsAt,
): string {
  const referenceYear = OSLO_YEAR.format(reference);
  const startLabel = DAY_MONTH.format(startsAt);
  const sameDay = DAY_MONTH.format(startsAt) === DAY_MONTH.format(endsAt);

  if (sameDay) return withYear(startLabel, startsAt, referenceYear);

  // Samme måned holder det med dagen først («13.–15. mars»). Krysser perioden
  // en måned — en kurskjøring gjør alltid det — må måneden med, ellers leses
  // 24. april–13. september som «24.–13. sep.».
  const sameMonth =
    MONTH_ONLY.format(startsAt) === MONTH_ONLY.format(endsAt) &&
    OSLO_YEAR.format(startsAt) === OSLO_YEAR.format(endsAt);
  const startPart = sameMonth
    ? `${stripTrailingDot(DAY_ONLY.format(startsAt))}.`
    : withYear(startLabel, startsAt, OSLO_YEAR.format(endsAt));

  return withYear(
    `${startPart}–${DAY_MONTH.format(endsAt)}`,
    endsAt,
    referenceYear,
  );
}

/**
 * Datolinje med klokkeslett for samlingsoversikter, i Europe/Oslo:
 * «søn 20. sep. · 09:00–16:00», flerdagers «13.–15. mars · 09:00–16:00».
 */
export function sessionScheduleLabel(
  startsAt: Date,
  endsAt: Date,
  reference: Date = startsAt,
): string {
  const sameDay = DAY_MONTH.format(startsAt) === DAY_MONTH.format(endsAt);
  const dateLabel = sessionDateLabel(startsAt, endsAt, reference);
  const datePart = sameDay
    ? `${stripTrailingDot(WEEKDAY.format(startsAt))} ${dateLabel}`
    : dateLabel;

  return `${datePart} · ${TIME.format(startsAt)}–${TIME.format(endsAt)}`;
}

export function buildCourseTimeline(
  sessions: readonly TimelineSessionInput[],
  deadlines: readonly TimelineDeadlineInput[],
  now: Date,
  options: Readonly<{
    /** Lærerflaten peker samlinger mot sin egen oppmøteføring. */
    sessionHref?: (sessionId: string) => string;
  }> = {},
): CourseTimelineView {
  const sessionHref =
    options.sessionHref ?? ((id: string) => sessionPageHref(id));
  const entries: { sortAt: Date; event: TimelineEvent }[] = [];

  for (const session of sessions) {
    entries.push({
      sortAt: session.startsAt,
      event: {
        id: `session-${session.id}`,
        kind: "session",
        title: session.title,
        dateLabel: sessionDateLabel(session.startsAt, session.endsAt, now),
        href: sessionHref(session.id),
        state: session.endsAt.getTime() < now.getTime() ? "done" : "upcoming",
      },
    });
  }

  const undated: TimelineEvent[] = [];

  for (const deadline of deadlines) {
    const event: TimelineEvent = {
      id: deadline.deadline
        ? `deadline-${deadline.activityId}`
        : `requirement-${deadline.activityId}`,
      kind: "deadline",
      title: deadline.title,
      dateLabel: deadline.deadline
        ? withYear(
            DAY_MONTH.format(deadline.deadline),
            deadline.deadline,
            OSLO_YEAR.format(now),
          )
        : "Uten frist",
      href: deadline.href ?? `/student/assignments/${deadline.activityId}`,
      state: requirementState(deadline, now),
    };

    if (deadline.deadline) {
      entries.push({ sortAt: deadline.deadline, event });
    } else {
      undated.push(event);
    }
  }

  entries.sort((left, right) => left.sortAt.getTime() - right.sortAt.getTime());

  return {
    events: entries.map((entry) => entry.event),
    undated,
    nowIndex: entries.filter((entry) => entry.sortAt.getTime() <= now.getTime())
      .length,
    todayLabel: FULL_DATE.format(now),
  };
}

/** Vedtaket leses av den delte rangstigen; kun frist-utledningen er lokal. */
function requirementState(
  requirement: TimelineDeadlineInput,
  now: Date,
): TimelineEvent["state"] {
  const outcome = submissionOutcome(
    requirement.completed,
    requirement.submissionState,
  );
  if (outcome) return outcome;
  if (requirement.deadline && requirement.deadline.getTime() < now.getTime()) {
    return "overdue";
  }
  return "upcoming";
}
