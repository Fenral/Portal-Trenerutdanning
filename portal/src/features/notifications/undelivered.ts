import type { SupabaseClient } from "@supabase/supabase-js";

export type UndeliveredEmail = Readonly<{
  eventId: string;
  subject: string;
  courseRunId: string | null;
  courseTitle: string | null;
  enrollmentId: string | null;
  recipientName: string | null;
  recipientEmail: string | null;
  reason: string;
  occurredAt: string;
}>;

const SUBJECT: Readonly<Record<string, string>> = {
  welcome: "Velkomst",
  welcome_contact: "Beskjed til klubbkontakten",
  login_reminder: "Påminnelse om innlogging",
  missing_reminder: "Påminnelse om det som mangler",
  announcement: "Beskjed fra tavla",
  invitation: "Invitasjon",
  deadline_reminder: "Påminnelse om frist",
  session_reminder: "Påminnelse om samling",
  session_change: "Endret samling",
  review_result: "Vurdering",
  new_deadline: "Ny frist",
  completion: "Diplom",
  message_received: "Ny melding",
  deadline_passed: "Frist som er ute",
  attendance_reminder: "Påminnelse om oppmøte",
  teacher_assigned: "Ny kurslærer",
  course_moved: "Flyttet til nytt kurs",
  course_cancelled: "Avlyst kurs",
  mentor_signoff: "Praksisen til kontaktperson",
  mentor_reminder: "Påminnelse til kontaktperson",
};

/** Hvorfor e-posten ikke kom fram, slik administratoren trenger å vite det. */
export const OUTCOME_REASON: Readonly<Record<string, string>> = {
  bounced: "Avvist. Sjekk at adressen er riktig.",
  failed: "Kunne ikke sendes.",
  expired: "Ble ikke sendt i tide.",
};

/** E-postene de siste 60 dagene som ikke kom fram. Bare for administrator. */
export async function loadUndeliveredEmails(
  client: SupabaseClient,
): Promise<readonly UndeliveredEmail[]> {
  const { data, error } = await client.rpc("list_undelivered_emails");
  if (error) throw new Error(`UNDELIVERED_EMAILS_FAILED:${error.message}`);
  return ((data ?? []) as Readonly<Record<string, string | null>>[]).map(
    (row) => ({
      eventId: row.event_id ?? "",
      subject: SUBJECT[row.template ?? ""] ?? "Varsel",
      courseRunId: row.course_run_id,
      courseTitle: row.course_title,
      enrollmentId: row.enrollment_id,
      recipientName: row.recipient_name,
      recipientEmail: row.recipient_email,
      reason: OUTCOME_REASON[row.outcome ?? ""] ?? "Kom ikke fram.",
      occurredAt: row.occurred_at ?? "",
    }),
  );
}

export type Onboarding = Readonly<{
  lastSignInAt: string | null;
  contactName: string | null;
  contactEmail: string | null;
  /** Null når velkomst-e-post aldri er bestilt. */
  welcome: Readonly<{ outcome: string; at: string }> | null;
}>;

/** Innlogging og velkomst-e-post per deltaker på kurset. */
export async function loadCourseOnboarding(
  client: SupabaseClient,
  courseRunId: string,
): Promise<ReadonlyMap<string, Onboarding>> {
  const { data, error } = await client.rpc("get_course_onboarding", {
    target_course_run_id: courseRunId,
  });
  if (error) throw new Error(`COURSE_ONBOARDING_FAILED:${error.message}`);
  return new Map(
    ((data ?? []) as Readonly<Record<string, string | null>>[]).map((row) => [
      row.enrollment_id ?? "",
      {
        lastSignInAt: row.last_sign_in_at,
        contactName: row.contact_name,
        contactEmail: row.contact_email,
        welcome: row.welcome_outcome
          ? { outcome: row.welcome_outcome, at: row.welcome_at ?? "" }
          : null,
      },
    ]),
  );
}

const day = new Intl.DateTimeFormat("nb-NO", {
  dateStyle: "medium",
  timeZone: "Europe/Oslo",
});

/** «Sendt 29. des. 2026», «På vei» … */
export function welcomeLabel(welcome: Onboarding["welcome"]): string {
  if (!welcome) return "Ikke sendt";
  switch (welcome.outcome) {
    case "queued":
      return "På vei";
    case "sent":
      return `Sendt ${day.format(new Date(welcome.at))}`;
    case "cancelled":
      return "Ikke sendt, innloggingen er sperret";
    default:
      return OUTCOME_REASON[welcome.outcome] ?? "Kom ikke fram.";
  }
}

export function signInLabel(lastSignInAt: string | null): string {
  return lastSignInAt
    ? `Sist ${day.format(new Date(lastSignInAt))}`
    : "Aldri logget inn";
}
