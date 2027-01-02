import type { SupabaseClient } from "@supabase/supabase-js";

import { issueLogin } from "@/features/access/accounts/admin-accounts";
import { LOGIN_LINK_PATH } from "@/features/access/accounts/login-link";
import { withTeacherScope } from "@/features/access/teacher-scope";
import { buildInvitationToken } from "@/features/access/invitations/token";
import {
  supervisorLinkUrl,
  supervisorMailSubject,
  supervisorMailText,
} from "@/features/practice/supervisor-link";

import {
  firstNameOf,
  renderAnnouncementEmail,
  renderEmail,
  renderWelcomeContactEmail,
  renderWelcomeEmail,
  type NotificationTemplate,
  type RenderedEmail,
} from "./templates";
import { courseFactsText, loadCourseFacts } from "./course-notices";
import type { NotificationTransport } from "./transport";

// Retry-plan etter feil nr. 1..5; RPC-en stopper og oppretter incident ved 5 feil,
// så 12h-steget brukes bare hvis maksgrensen heves i databasen.
export const RETRY_DELAYS_MS = [
  60_000, 300_000, 1_800_000, 7_200_000, 43_200_000,
] as const;

// Varsler som har ligget lenger enn dette, sendes ikke. Ellers ville alle
// varsler fra før e-posten ble satt opp, gått ut samtidig den dagen den virker.
export const MAX_NOTIFICATION_AGE_MS = 3 * 24 * 60 * 60 * 1000;

const deadlineFormat = new Intl.DateTimeFormat("nb-NO", {
  dateStyle: "long",
  timeZone: "Europe/Oslo",
});

function dueOnFrom(payload: Record<string, unknown>): string | undefined {
  if (typeof payload.deadlineAt === "string") {
    return deadlineFormat.format(new Date(payload.deadlineAt));
  }
  // Ren dato (YYYY-MM-DD): midt på dagen, så tidssonen ikke flytter den.
  if (typeof payload.dueDate === "string") {
    return deadlineFormat.format(new Date(`${payload.dueDate}T12:00:00Z`));
  }
  return typeof payload.dueOn === "string" ? payload.dueOn : undefined;
}

/** Påminnelsene studenten kan skru av; valget står på Hjelp-siden. */
const OPTIONAL_TEMPLATES: ReadonlySet<NotificationTemplate> = new Set([
  "deadline_reminder",
  "session_reminder",
  "deadline_passed",
]);

/** Hva deltakeren gjør nå, når en frist har gått ut. */
function afterDeadlineInfo(payload: Record<string, unknown>): string {
  if (typeof payload.nextDueDate === "string") {
    const next = deadlineFormat.format(
      new Date(`${payload.nextDueDate}T12:00:00Z`),
    );
    return `Du har et nytt forsøk. Ny frist: ${next}.`;
  }
  return payload.exhausted === true
    ? "Du har brukt alle forsøkene. Ta kontakt med kurslæreren din."
    : "Se i portalen hva du gjør nå.";
}

/** Meldingsvarsler går til begge parter, og hver har sin egen innboks. */
function messagePath(
  toStudent: boolean,
  enrollmentId: string,
  courseRunId: string,
): string {
  return toStudent
    ? "/student/messages"
    : withTeacherScope(`/teacher/inbox/${enrollmentId}`, courseRunId);
}

/** Lenken går rett til det e-posten gjelder når hendelsen sier hvor. */
function actionUrlFrom(portalUrl: string, path: unknown): string {
  return typeof path === "string" && /^\/[a-z]/.test(path)
    ? new URL(path, portalUrl).toString()
    : portalUrl;
}

const HANDLED_EVENT_TYPES = ["notification.email", "invitation.email"];

type OutboxEventRow = Readonly<{
  id: string;
  event_type: string;
  payload: Record<string, unknown>;
  attempts: number;
  created_at: string;
}>;

export type ProcessOutboxResult = Readonly<{
  claimed: number;
  delivered: number;
  retried: number;
  incidents: number;
}>;

type WorkerOptions = Readonly<{
  client: SupabaseClient;
  transport: NotificationTransport;
  activationBaseUrl: string;
  portalUrl: string;
  now?: () => Date;
  batchSize?: number;
}>;

function throwSupabaseError(error: { message: string; code?: string }): never {
  const suffix = error.code ? ` (${error.code})` : "";
  throw new Error(`${error.message}${suffix}`);
}

function notificationEmail(
  event: OutboxEventRow,
  options: WorkerOptions,
  recipient: Readonly<{
    firstName: string;
    courseTitle: string;
    enrollmentId: string;
    courseRunId: string;
    toStudent: boolean;
  }>,
): RenderedEmail {
  const template = String(event.payload.template ?? "") as NotificationTemplate;
  return renderEmail(template, {
    firstName: recipient.firstName,
    courseTitle: recipient.courseTitle,
    dueOn: dueOnFrom(event.payload),
    detail:
      typeof event.payload.detail === "string"
        ? event.payload.detail
        : undefined,
    info:
      template === "deadline_passed"
        ? afterDeadlineInfo(event.payload)
        : template === "session_change" &&
            typeof event.payload.info === "string"
          ? event.payload.info
          : undefined,
    actionUrl: actionUrlFrom(
      options.portalUrl,
      template === "message_received"
        ? messagePath(
            recipient.toStudent,
            recipient.enrollmentId,
            recipient.courseRunId,
          )
        : event.payload.path,
    ),
    settingsUrl: OPTIONAL_TEMPLATES.has(template)
      ? new URL("/student/hjelp#varsler", options.portalUrl).toString()
      : undefined,
  });
}

/** Teksten hentes nå, så en rettet beskjed sendes rettet. null = slettet. */
async function announcementEmail(
  event: OutboxEventRow,
  options: WorkerOptions,
  recipient: Readonly<{ firstName: string; courseTitle: string }>,
): Promise<RenderedEmail | null> {
  const { data, error } = await options.client
    .from("course_announcements")
    .select("title,body,link_url,contact_info")
    .eq("id", String(event.payload.announcementId ?? ""))
    .maybeSingle();
  if (error) throwSupabaseError(error);
  const announcement = data as {
    title: string;
    body: string;
    link_url: string | null;
    contact_info: string | null;
  } | null;
  if (!announcement?.contact_info) return null;
  return renderAnnouncementEmail({
    ...recipient,
    title: announcement.title,
    body: announcement.body,
    linkUrl: announcement.link_url,
    contactInfo: announcement.contact_info,
    actionUrl: actionUrlFrom(options.portalUrl, event.payload.path),
  });
}

/**
 * Velkomst-e-posten lager innloggingen til deltakeren. Den personlige lenken
 * finnes bare i minnet her. Den som har logget inn før, beholder passordet
 * sitt og får en vanlig lenke til portalen.
 */
async function welcomeEmail(
  event: OutboxEventRow,
  options: WorkerOptions,
  recipient: Readonly<{
    firstName: string;
    courseTitle: string;
    profileId: string;
  }>,
): Promise<RenderedEmail | null> {
  const accounts = await options.client
    .from("user_accounts")
    .select("user_id,is_active")
    .eq("profile_id", recipient.profileId);
  if (accounts.error) throwSupabaseError(accounts.error);
  const rows = accounts.data as { user_id: string; is_active: boolean }[];
  const active = rows.filter((account) => account.is_active);
  if (rows.length > 0 && active.length === 0) return null;

  let hasSignedIn = false;
  for (const account of active) {
    const { data, error } = await options.client.auth.admin.getUserById(
      account.user_id,
    );
    if (error) throwSupabaseError(error);
    hasSignedIn ||= Boolean(data.user?.last_sign_in_at);
  }
  const reminder = event.payload.template === "login_reminder";
  if (hasSignedIn) {
    // Har deltakeren logget inn siden, er påminnelsen unødvendig.
    if (reminder) return null;
    return renderWelcomeEmail({
      ...recipient,
      portalUrl: options.portalUrl,
      login: null,
    });
  }

  const requestedBy = String(event.payload.requestedBy ?? "");
  const credential = await issueLogin(
    options.client,
    { profileId: requestedBy, userId: "" },
    recipient.profileId,
    { keepOlderLinks: true },
  );
  const link = new URL(LOGIN_LINK_PATH, options.portalUrl);
  link.searchParams.set("kode", credential.loginToken);
  return renderWelcomeEmail({
    ...recipient,
    portalUrl: options.portalUrl,
    reminder,
    login: {
      email: credential.email,
      url: link.toString(),
      expiresOn: deadlineFormat.format(new Date(credential.expiresAt)),
    },
  });
}

/** Beskjeden til klubbkontakten om hvem som er meldt på og har fått e-post. */
async function sendWelcomeContactEmail(
  event: OutboxEventRow,
  options: WorkerOptions,
): Promise<string> {
  const ids = Array.isArray(event.payload.enrollmentIds)
    ? event.payload.enrollmentIds.map(String)
    : [];
  const [contact, enrollments] = await Promise.all([
    options.client
      .from("enrollment_contacts")
      .select("contact_name,contact_email")
      .eq("enrollment_id", String(event.payload.enrollmentId ?? ""))
      .maybeSingle(),
    options.client
      .from("enrollments")
      .select(
        "profiles!enrollments_profile_id_fkey(display_name),course_runs!enrollments_course_run_id_fkey(title)",
      )
      .in("id", ids)
      .eq("status", "active"),
  ]);
  if (contact.error) throwSupabaseError(contact.error);
  if (enrollments.error) throwSupabaseError(enrollments.error);
  const rows = (enrollments.data ?? []) as unknown as Readonly<{
    profiles: Readonly<{ display_name: string }>;
    course_runs: Readonly<{ title: string }>;
  }>[];
  if (!contact.data || rows.length === 0) return "not-sent:no-recipient";

  const email = renderWelcomeContactEmail({
    contactName: contact.data.contact_name,
    courseTitle: rows[0].course_runs.title,
    participants: rows
      .map((row) => row.profiles.display_name)
      .sort((left, right) => left.localeCompare(right, "nb-NO")),
  });
  const result = await options.transport.sendEmail({
    to: contact.data.contact_email,
    subject: email.subject,
    text: email.text,
    correlationId: event.id,
  });
  return result.providerMessageId;
}

/**
 * Praksisen til mentoren, og purringen etter sju dager. Lenkens kode lages
 * her og finnes bare i e-posten. Den blir gyldig først når e-posten er sendt,
 * så en sending som feiler, ikke ødelegger lenken mentoren alt har.
 */
async function sendMentorEmail(
  event: OutboxEventRow,
  options: WorkerOptions,
): Promise<string> {
  const linkId = String(event.payload.linkId ?? "");
  const mail = await options.client.rpc("get_practice_mentor_mail", {
    target_link_id: linkId,
  });
  if (mail.error) throwSupabaseError(mail.error);
  const link = mail.data as {
    supervisorName: string;
    supervisorEmail: string;
    studentName: string;
    expiresAt: string;
  } | null;
  // Mentoren har svart, eller praksisen er tatt tilbake.
  if (!link) return "not-sent:reminder-not-needed";

  const reminder = event.payload.template === "mentor_reminder";
  const token = buildInvitationToken();
  const result = await options.transport.sendEmail({
    to: link.supervisorEmail,
    subject: supervisorMailSubject(link.studentName, reminder),
    text: supervisorMailText({
      ...link,
      url: supervisorLinkUrl(options.portalUrl, token.rawToken),
      reminder,
    }),
    correlationId: event.id,
  });
  const marked = await options.client.rpc("mark_practice_link_emailed", {
    target_link_id: linkId,
    target_token_hash: token.tokenHash,
  });
  if (marked.error) throwSupabaseError(marked.error);
  return result.providerMessageId;
}

/** Til kurslæreren. Hendelsen hører til et kurs, ikke til en påmelding. */
async function sendStaffEmail(
  event: OutboxEventRow,
  options: WorkerOptions,
): Promise<string> {
  const [profile, courseRun] = await Promise.all([
    options.client
      .from("profiles")
      .select("display_name,normalized_email")
      .eq("id", String(event.payload.recipientProfileId ?? ""))
      .single(),
    options.client
      .from("course_runs")
      .select("title")
      .eq("id", String(event.payload.courseRunId ?? ""))
      .single(),
  ]);
  if (profile.error) throwSupabaseError(profile.error);
  if (courseRun.error) throwSupabaseError(courseRun.error);

  // Er oppmøtet ført siden hendelsen ble lagt i kø, trengs ikke e-posten.
  const sessionId = String(event.payload.sessionId ?? "");
  const [enrollments, attendance] = await Promise.all([
    options.client
      .from("enrollments")
      .select("id", { count: "exact", head: true })
      .eq("course_run_id", String(event.payload.courseRunId ?? ""))
      .eq("status", "active"),
    options.client
      .from("attendance_records")
      .select("id,enrollments!inner(status)", { count: "exact", head: true })
      .eq("session_id", sessionId)
      .eq("enrollments.status", "active"),
  ]);
  if (enrollments.error) throwSupabaseError(enrollments.error);
  if (attendance.error) throwSupabaseError(attendance.error);
  if ((attendance.count ?? 0) >= (enrollments.count ?? 0)) {
    return "not-sent:reminder-not-needed";
  }

  const email = renderEmail("attendance_reminder", {
    firstName: firstNameOf(
      (profile.data as { display_name: string }).display_name,
    ),
    courseTitle: (courseRun.data as { title: string }).title,
    dueOn: dueOnFrom(event.payload),
    detail:
      typeof event.payload.detail === "string"
        ? event.payload.detail
        : undefined,
    actionUrl: actionUrlFrom(options.portalUrl, event.payload.path),
  });
  const result = await options.transport.sendEmail({
    to: (profile.data as { normalized_email: string }).normalized_email,
    subject: email.subject,
    text: email.text,
    correlationId: event.id,
  });
  return result.providerMessageId;
}

/** Ny kurslærer, og kurslærere på et kurs som er avlyst. */
async function sendTeacherNotice(
  event: OutboxEventRow,
  options: WorkerOptions,
  now: Date,
): Promise<string> {
  const courseRunId = String(event.payload.courseRunId ?? "");
  const assigned = event.payload.template === "teacher_assigned";
  const [profile, courseRun, assignment] = await Promise.all([
    options.client
      .from("profiles")
      .select("display_name,normalized_email")
      .eq("id", String(event.payload.recipientProfileId ?? ""))
      .single(),
    options.client
      .from("course_runs")
      .select("title,status")
      .eq("id", courseRunId)
      .single(),
    assigned
      ? options.client
          .from("role_assignments")
          .select("revoked_at")
          .eq("id", String(event.payload.assignmentId ?? ""))
          .maybeSingle()
      : null,
  ]);
  if (profile.error) throwSupabaseError(profile.error);
  if (courseRun.error) throwSupabaseError(courseRun.error);
  if (assignment?.error) throwSupabaseError(assignment.error);
  const run = courseRun.data as { title: string; status: string };
  // Tatt av kurset igjen, eller kurset er avlyst, før e-posten gikk.
  if (
    assigned &&
    (!assignment?.data ||
      assignment.data.revoked_at ||
      run.status === "cancelled")
  ) {
    return "not-sent:reminder-not-needed";
  }

  const recipient = profile.data as {
    display_name: string;
    normalized_email: string;
  };
  const facts = assigned
    ? courseFactsText(await loadCourseFacts(options.client, courseRunId), now, {
        teachers: false,
      })
    : null;
  const email = renderEmail(
    assigned ? "teacher_assigned" : "course_cancelled",
    {
      firstName: firstNameOf(recipient.display_name),
      courseTitle: run.title,
      info: assigned
        ? [
            facts,
            "Deltakerne på kurset ser e-posten og mobilnummeret ditt. Mobilnummeret retter du under Hjelp i portalen.",
          ]
            .filter(Boolean)
            .join("\n\n")
        : reasonFrom(event.payload),
      actionUrl: assigned
        ? actionUrlFrom(options.portalUrl, event.payload.path)
        : undefined,
    },
  );
  const result = await options.transport.sendEmail({
    to: recipient.normalized_email,
    subject: email.subject,
    text: email.text,
    correlationId: event.id,
  });
  return result.providerMessageId;
}

function reasonFrom(payload: Record<string, unknown>): string | undefined {
  return typeof payload.info === "string" && payload.info
    ? payload.info
    : undefined;
}

/** Til deltakeren, når kurset er avlyst eller hen er flyttet til et annet. */
async function courseChangeEmail(
  event: OutboxEventRow,
  options: WorkerOptions,
  now: Date,
  recipient: Readonly<{
    firstName: string;
    courseTitle: string;
    courseRunId: string;
    status: string;
  }>,
): Promise<RenderedEmail | null> {
  if (event.payload.template === "course_cancelled") {
    return renderEmail("course_cancelled", {
      ...recipient,
      info: [
        reasonFrom(event.payload),
        "Det du har gjort, er tatt vare på og kan brukes på et annet kurs.",
      ]
        .filter(Boolean)
        .join("\n\n"),
    });
  }
  // Flyttet videre eller sluttet før e-posten gikk.
  if (
    event.payload.courseRunId !== recipient.courseRunId ||
    recipient.status !== "active"
  ) {
    return null;
  }
  const facts = await loadCourseFacts(options.client, recipient.courseRunId);
  return renderEmail("course_moved", {
    ...recipient,
    info: courseFactsText(facts, now, { teachers: true }) || undefined,
    actionUrl: actionUrlFrom(options.portalUrl, event.payload.path),
  });
}

async function sendNotificationEmail(
  event: OutboxEventRow,
  options: WorkerOptions,
  now: Date,
): Promise<string> {
  if (now.getTime() - Date.parse(event.created_at) > MAX_NOTIFICATION_AGE_MS) {
    return "not-sent:expired";
  }
  if (event.payload.template === "welcome_contact") {
    return sendWelcomeContactEmail(event, options);
  }
  if (
    event.payload.template === "mentor_signoff" ||
    event.payload.template === "mentor_reminder"
  ) {
    return sendMentorEmail(event, options);
  }
  if (event.payload.template === "attendance_reminder") {
    return sendStaffEmail(event, options);
  }
  if (
    event.payload.template === "teacher_assigned" ||
    (event.payload.template === "course_cancelled" &&
      !event.payload.enrollmentId)
  ) {
    return sendTeacherNotice(event, options, now);
  }

  const enrollmentId = String(event.payload.enrollmentId ?? "");
  const enrollment = await options.client
    .from("enrollments")
    .select("id,profile_id,course_run_id,status")
    .eq("id", enrollmentId)
    .single();
  if (enrollment.error) throwSupabaseError(enrollment.error);
  const { profile_id, course_run_id, status } = enrollment.data as {
    profile_id: string;
    course_run_id: string;
    status: string;
  };

  // Meldingsvarsler kan gå til motparten (f.eks. lærer) i stedet for
  // deltakeren på enrollmenten; payload bærer da recipientProfileId.
  const recipientProfileId =
    typeof event.payload.recipientProfileId === "string" &&
    event.payload.recipientProfileId
      ? event.payload.recipientProfileId
      : profile_id;

  const [profile, courseRun] = await Promise.all([
    options.client
      .from("profiles")
      .select("display_name,normalized_email")
      .eq("id", recipientProfileId)
      .single(),
    options.client
      .from("course_runs")
      .select("title")
      .eq("id", course_run_id)
      .single(),
  ]);
  if (profile.error) throwSupabaseError(profile.error);
  if (courseRun.error) throwSupabaseError(courseRun.error);

  const firstName = firstNameOf(
    (profile.data as { display_name: string }).display_name,
  );
  const courseTitle = (courseRun.data as { title: string }).title;
  const email =
    event.payload.template === "announcement"
      ? await announcementEmail(event, options, { firstName, courseTitle })
      : event.payload.template === "welcome" ||
          event.payload.template === "login_reminder"
        ? await welcomeEmail(event, options, {
            firstName,
            courseTitle,
            profileId: profile_id,
          })
        : event.payload.template === "course_moved" ||
            event.payload.template === "course_cancelled"
          ? await courseChangeEmail(event, options, now, {
              firstName,
              courseTitle,
              courseRunId: course_run_id,
              status,
            })
          : notificationEmail(event, options, {
              firstName,
              courseTitle,
              enrollmentId,
              courseRunId: course_run_id,
              toStudent: recipientProfileId === profile_id,
            });
  if (!email) {
    return event.payload.template === "announcement"
      ? "not-sent:announcement-deleted"
      : event.payload.template === "welcome"
        ? "not-sent:login-blocked"
        : "not-sent:reminder-not-needed";
  }

  const result = await options.transport.sendEmail({
    to: (profile.data as { normalized_email: string }).normalized_email,
    subject: email.subject,
    text: email.text,
    correlationId: event.id,
  });
  return result.providerMessageId;
}

async function sendInvitationEmail(
  event: OutboxEventRow,
  options: WorkerOptions,
): Promise<string> {
  const invitationId = String(event.payload.invitationId ?? "");
  const invitation = await options.client
    .from("invitations")
    .select("id,normalized_email,claimed_at")
    .eq("id", invitationId)
    .single();
  if (invitation.error) throwSupabaseError(invitation.error);
  const row = invitation.data as {
    normalized_email: string;
    claimed_at: string | null;
  };

  if (row.claimed_at) {
    return "not-sent:already-claimed";
  }

  // Rå-token finnes kun i minnet her; databasen får bare den nye hashen.
  const token = buildInvitationToken();
  const activationUrl = new URL(options.activationBaseUrl);
  activationUrl.searchParams.set("token", token.rawToken);

  const result = await options.transport.sendInvitation({
    invitationId,
    recipientEmail: row.normalized_email,
    activationUrl: activationUrl.toString(),
    correlationId: event.id,
  });

  // Roter hashen først ETTER vellykket sending: feiler sendingen beholder
  // invitasjonen forrige gyldige token i stedet for en hash uten token —
  // ellers kan 5 feilede forsøk brikke lenken permanent. Feiler selve
  // rotasjonen etter sending, retryes hele hendelsen med et nytt token.
  const rotation = await options.client.rpc("rotate_invitation_token", {
    target_invitation_id: invitationId,
    new_token_hash: token.tokenHash,
  });
  if (rotation.error) throwSupabaseError(rotation.error);

  return result.providerMessageId;
}

export async function processOutboxOnce(
  options: WorkerOptions,
): Promise<ProcessOutboxResult> {
  const now = options.now ?? (() => new Date());
  // Uten now-override styrer databaseklokken claimingen (claim_now default now());
  // det unngår drift mellom node- og Postgres-klokke.
  const claimResult = await options.client.rpc("claim_notification_events", {
    target_event_types: HANDLED_EVENT_TYPES,
    batch_size: options.batchSize ?? 20,
    ...(options.now ? { claim_now: now().toISOString() } : {}),
  });
  if (claimResult.error) throwSupabaseError(claimResult.error);
  const events = (claimResult.data ?? []) as OutboxEventRow[];

  let delivered = 0;
  let retried = 0;
  let incidents = 0;

  for (const event of events) {
    try {
      const providerMessageId =
        event.event_type === "invitation.email"
          ? await sendInvitationEmail(event, options)
          : await sendNotificationEmail(event, options, now());

      const completion = await options.client.rpc(
        "complete_notification_event",
        {
          target_event_id: event.id,
          target_provider_message_id: providerMessageId,
        },
      );
      if (completion.error) throwSupabaseError(completion.error);
      delivered += 1;
    } catch (error) {
      const errorCode = (
        error instanceof Error ? error.message : "UNKNOWN_ERROR"
      ).slice(0, 120);
      const delayMs =
        RETRY_DELAYS_MS[
          Math.min(event.attempts - 1, RETRY_DELAYS_MS.length - 1)
        ];
      const failure = await options.client.rpc("fail_notification_event", {
        target_event_id: event.id,
        target_error_code: errorCode,
        retry_at: new Date(now().getTime() + delayMs).toISOString(),
      });
      if (failure.error) throwSupabaseError(failure.error);
      if (failure.data === "incident_created") {
        incidents += 1;
      } else {
        retried += 1;
      }
    }
  }

  return { claimed: events.length, delivered, retried, incidents };
}
