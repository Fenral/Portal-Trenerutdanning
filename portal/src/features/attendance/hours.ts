/**
 * Delte timeregler for oppmøteføring. Brukes av både deltakerprofilens
 * oppmøteeditor og den inline føringen på lærerens samlingsside, slik at
 * domenereglene bare finnes ett sted.
 */

/** Standard planlagt varighet (7 timer) når samlingen mangler oppmøterad. */
export const DEFAULT_PLANNED_MINUTES = 420;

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
