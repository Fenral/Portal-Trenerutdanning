/**
 * ÉN statusregel for frister, brukt i alle lister (Hjem, Mine kurs,
 * Innleveringer, Studieløpet). Før dette viste Hjem en passert frist som rød
 * «Utløpt», Mine kurs som gul «Fristen er utløpt» og Innleveringer som nøytral
 * «Ikke levert» — samme krav, tre ulike svar.
 *
 * Rekkefølgen avgjør: godkjent > levert > utløpt > snart > kommende.
 */

import type { StatusTone } from "@/components/ui/Status";

/** «Snart» betyr at fristen er innen så mange dager. */
export const DEADLINE_SOON_DAYS = 7;

const DAY_MS = 24 * 60 * 60 * 1000;

export type DeadlineStatus =
  "overdue" | "soon" | "upcoming" | "submitted" | "approved";

export const DEADLINE_STATUS_LABEL: Readonly<Record<DeadlineStatus, string>> = {
  overdue: "Utløpt",
  soon: "Frist snart",
  upcoming: "Kommende",
  submitted: "Levert",
  approved: "Godkjent",
};

export const DEADLINE_STATUS_TONE: Readonly<
  Record<DeadlineStatus, StatusTone>
> = {
  overdue: "error",
  soon: "warning",
  upcoming: "neutral",
  submitted: "info",
  approved: "success",
};

export type DeadlineStatusInput = Readonly<{
  /** Fristen; null = kravet har ingen frist. */
  deadline: Date | string | null;
  now: Date;
  /** Levert og ligger hos kurslæreren. */
  submitted?: boolean;
  /** Godkjent / gjennomført. */
  approved?: boolean;
}>;

/**
 * Status for ett krav med (eventuell) frist. Uten frist og uten levering
 * finnes ingen fristtilstand: da returneres null.
 */
export function deadlineStatus(
  input: DeadlineStatusInput,
): DeadlineStatus | null {
  if (input.approved) return "approved";
  if (input.submitted) return "submitted";
  if (input.deadline === null) return null;
  const at =
    input.deadline instanceof Date ? input.deadline : new Date(input.deadline);
  const distance = at.getTime() - input.now.getTime();
  if (distance < 0) return "overdue";
  if (distance <= DEADLINE_SOON_DAYS * DAY_MS) return "soon";
  return "upcoming";
}

export function deadlineStatusView(input: DeadlineStatusInput): Readonly<{
  status: DeadlineStatus;
  label: string;
  tone: StatusTone;
}> | null {
  const status = deadlineStatus(input);
  if (!status) return null;
  return {
    status,
    label: DEADLINE_STATUS_LABEL[status],
    tone: DEADLINE_STATUS_TONE[status],
  };
}
