export type NotificationTemplate =
  | "invitation"
  | "due_reminder"
  | "deadline_reminder"
  | "session_reminder"
  | "review_result"
  | "new_deadline"
  | "recommended_before_session"
  | "access_withdrawn"
  | "access_reopened"
  | "completion"
  | "message_received"
  | "session_change";

export type EmailTemplateParams = Readonly<{
  firstName: string;
  courseTitle: string;
  dueOn?: string;
  /** Hva som er endret, for eksempel «Avlyst: Samling 2». */
  detail?: string;
  actionUrl?: string;
  /** Hvor påminnelser skrus av; bare for dem studenten kan skru av. */
  settingsUrl?: string;
}>;

export type RenderedEmail = Readonly<{ subject: string; text: string }>;

export function notificationKey(
  input: Readonly<{
    courseRunId: string;
    personId: string;
    type: string;
    scheduledAt: string | Date;
  }>,
): string {
  const scheduledAt = new Date(input.scheduledAt).toISOString();
  return `${input.courseRunId}:${input.personId}:${input.type}:${scheduledAt}`;
}

export function firstNameOf(displayName: string): string {
  return displayName.trim().split(/\s+/)[0] || "deltaker";
}

type TemplateCopy = Readonly<{
  subject: (courseTitle: string) => string;
  body: (courseTitle: string, dueOn?: string, detail?: string) => string;
}>;

const COPY: Record<NotificationTemplate, TemplateCopy> = {
  invitation: {
    subject: (course) => `Invitasjon til ${course}`,
    body: (course) =>
      `du er invitert til ${course} i Trenerutdanning. Bruk lenken under for å aktivere tilgangen din.`,
  },
  due_reminder: {
    subject: (course) => `Påminnelse fra ${course}`,
    body: (course, dueOn) =>
      `du har en handling som venter i ${course}.${dueOn ? ` Frist: ${dueOn}.` : ""} Logg inn i portalen for å se hva som gjenstår.`,
  },
  deadline_reminder: {
    subject: (course) => `Fristen nærmer seg i ${course}`,
    body: (course, dueOn, detail) =>
      `du mangler å levere i ${course}.${detail ? ` Det gjelder: ${detail}.` : ""}${dueOn ? ` Frist: ${dueOn}.` : ""}`,
  },
  session_reminder: {
    subject: (course) => `Snart samling i ${course}`,
    body: (course, dueOn, detail) =>
      `${detail ?? "neste samling"} i ${course} starter${dueOn ? ` ${dueOn}` : " snart"}. Se program, tid og sted i portalen.`,
  },
  review_result: {
    subject: (course) => `Vurderingen din i ${course} er klar`,
    body: (course, dueOn) =>
      `en vurdering i ${course} er ferdig, og resultatet er tilgjengelig i portalen.${dueOn ? ` Ny frist: ${dueOn}.` : ""}`,
  },
  new_deadline: {
    subject: (course) => `Ny frist i ${course}`,
    body: (course, dueOn) =>
      `du har fått en ny frist i ${course}.${dueOn ? ` Frist: ${dueOn}.` : ""} Logg inn i portalen for detaljer.`,
  },
  recommended_before_session: {
    subject: (course) => `Anbefalt før neste samling i ${course}`,
    body: (course, dueOn) =>
      `det er anbefalt innhold å gjennomføre før neste samling i ${course}.${dueOn ? ` Samlingen starter ${dueOn}.` : ""}`,
  },
  access_withdrawn: {
    subject: (course) => `Tilgangen din til ${course} er avsluttet`,
    body: (course) =>
      `tilgangen din til ${course} er avsluttet. Kontakt kurslederen din hvis du mener dette er feil.`,
  },
  access_reopened: {
    subject: (course) => `Tilgangen din til ${course} er gjenåpnet`,
    body: (course) =>
      `tilgangen din til ${course} er gjenåpnet, og du kan fortsette der du slapp.`,
  },
  completion: {
    subject: (course) => `Gratulerer – ${course} er fullført`,
    body: (course) =>
      `du har fullført ${course}. Diplomet ditt er tilgjengelig i portalen.`,
  },
  // PII: selve meldingsteksten skal ALDRI inn i e-posten — kun et varsel.
  message_received: {
    subject: (course) => `Ny melding i ${course}`,
    body: (course) =>
      `du har fått en ny melding i ${course}. Logg inn i portalen for å lese og svare.`,
  },
  session_change: {
    subject: (course) => `Endring i samlingene i ${course}`,
    body: (course, _dueOn, detail) =>
      `det er en endring i samlingene i ${course}.${detail ? ` ${detail}.` : ""} Se tavla i portalen for tid og sted.`,
  },
};

export function renderEmail(
  template: NotificationTemplate,
  params: EmailTemplateParams,
): RenderedEmail {
  // PII-minimering: kun disse feltene kan nå e-posten, alt annet ignoreres.
  const { firstName, courseTitle, dueOn, detail, actionUrl, settingsUrl } =
    params;
  const copy = COPY[template];
  const lines = [
    `Hei ${firstName},`,
    "",
    copy.body(courseTitle, dueOn, detail),
  ];
  if (actionUrl) {
    lines.push("", `Gå til portalen: ${actionUrl}`);
  }
  lines.push("", "Vennlig hilsen", "Trenerutdanning");
  if (settingsUrl) {
    lines.push("", `Vil du ikke ha påminnelser? Skru dem av: ${settingsUrl}`);
  }

  return { subject: copy.subject(courseTitle), text: lines.join("\n") };
}

/**
 * En beskjed fra kursets tavle. Dette er den eneste e-posten som gjengir
 * tekst noen har skrevet: den er skrevet til hele kurset, og kurslæreren har
 * selv oppgitt kontaktinfoen.
 */
export function renderAnnouncementEmail(
  params: Readonly<{
    firstName: string;
    courseTitle: string;
    title: string;
    body: string;
    linkUrl: string | null;
    contactInfo: string;
    actionUrl: string;
  }>,
): RenderedEmail {
  const lines = [
    `Hei ${params.firstName},`,
    "",
    `Ny beskjed i ${params.courseTitle}:`,
    "",
    params.title,
  ];
  if (params.body) lines.push("", params.body);
  if (params.linkUrl) lines.push("", params.linkUrl);
  lines.push(
    "",
    `Se tavla: ${params.actionUrl}`,
    "",
    "Denne e-posten kan ikke besvares.",
    `Spørsmål? Kontakt ${params.contactInfo}`,
    "",
    "Vennlig hilsen",
    "Norges Golfforbund",
  );
  return {
    subject: `${params.courseTitle}: ${params.title}`,
    text: lines.join("\n"),
  };
}
