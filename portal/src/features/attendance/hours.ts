/**
 * Delte timeregler for oppmøteføring. Brukes av både deltakerprofilens
 * oppmøteeditor og den inline føringen på lærerens samlingsside, slik at
 * domenereglene bare finnes ett sted.
 */

/** Standard planlagt varighet (7 timer) når samlingen mangler oppmøterad. */
export const DEFAULT_PLANNED_MINUTES = 420;

/** Lengste samling som teller etter sin egen varighet, for eksempel webinar. */
const SHORT_SESSION_MINUTES = 240;

/**
 * Planlagt tid for en samling uten oppmøterad. En vanlig samling teller 7
 * timer. Et webinar på halvannen time skal ikke veie like mye som en helg,
 * så korte samlinger teller den tiden de varer, i hele timer.
 */
export function defaultPlannedMinutes(
  startsAt: string | null | undefined,
  endsAt: string | null | undefined,
): number {
  const minutes =
    startsAt && endsAt
      ? (Date.parse(endsAt) - Date.parse(startsAt)) / 60_000
      : NaN;
  return minutes > 0 && minutes <= SHORT_SESSION_MINUTES
    ? wholeHours(minutes) * 60
    : DEFAULT_PLANNED_MINUTES;
}

/** Timene administrator har satt, ellers standardregelen. */
export function plannedMinutesFor(
  session: Readonly<{
    starts_at: string;
    ends_at: string;
    planned_minutes?: number | null;
  }>,
): number {
  return (
    session.planned_minutes ??
    defaultPlannedMinutes(session.starts_at, session.ends_at)
  );
}

export function wholeHours(minutes: number): number {
  return Math.max(1, Math.round(minutes / 60));
}

export function absenceHoursFromMinutes(
  plannedMinutes: number,
  presentMinutes: number,
): number {
  return Math.max(0, Math.round((plannedMinutes - presentMinutes) / 60));
}

export function numericHours(value: string, maximum: number): number {
  const hours = Number(value);
  return Number.isInteger(hours) ? Math.min(maximum, Math.max(0, hours)) : 0;
}
