/**
 * Timeplan for fraværsføring: samlingen deles i hele timer fra start, og
 * læreren markerer timene deltakeren var borte. Valget lagres som lesbar
 * tekst i fraværsnotatet («09–10, 13–14»), så det ikke trengs nye kolonner
 * og eldre fritekstnotater fortsatt kan vises.
 */

import { DEFAULT_PLANNED_MINUTES } from "./hours";

const hourFormatter = new Intl.DateTimeFormat("nb-NO", {
  hour: "2-digit",
  hourCycle: "h23",
  timeZone: "Europe/Oslo",
});

const dayFormatter = new Intl.DateTimeFormat("sv-SE", {
  timeZone: "Europe/Oslo",
});

/**
 * Starten på timeplanen læreren markerer fravær i. Timer som strekker seg over
 * flere dager, får ikke plass i én dags timeplan: da skrives antallet i stedet.
 */
export function slotScheduleStart(
  startsAt: string | null | undefined,
  endsAt: string | null | undefined,
  plannedMinutes: number,
): string | null {
  if (!startsAt) return null;
  if (!endsAt || plannedMinutes <= DEFAULT_PLANNED_MINUTES) return startsAt;
  return dayFormatter.format(new Date(startsAt)) ===
    dayFormatter.format(new Date(endsAt))
    ? startsAt
    : null;
}

export function absenceSlotLabels(
  startsAt: string,
  plannedHours: number,
): string[] {
  const start = new Date(startsAt).getTime();
  if (!Number.isFinite(start) || plannedHours < 1) return [];
  return Array.from({ length: plannedHours }, (_, index) => {
    const from = hourFormatter.format(new Date(start + index * 3_600_000));
    const to = hourFormatter.format(new Date(start + (index + 1) * 3_600_000));
    return `${from}–${to}`;
  });
}

/** Hvilke timer et lagret notat peker på. Tomt når notatet er fritekst. */
export function slotsFromNote(
  note: string,
  labels: readonly string[],
): number[] {
  const parts = new Set(
    note
      .split(",")
      .map((part) => part.trim())
      .filter(Boolean),
  );
  if (parts.size === 0) return [];
  const indexes = labels.flatMap((label, index) =>
    parts.has(label) ? [index] : [],
  );
  return indexes.length === parts.size ? indexes : [];
}

export function noteFromSlots(
  labels: readonly string[],
  selected: readonly number[],
): string {
  return [...selected]
    .sort((a, b) => a - b)
    .map((index) => labels[index])
    .filter(Boolean)
    .join(", ");
}
