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
  | "session_change"
  | "missing_reminder"
  | "deadline_passed"
  | "attendance_reminder"
  | "teacher_assigned"
  | "course_moved"
  | "course_cancelled";

export type EmailTemplateParams = Readonly<{
  firstName: string;
  courseTitle: string;
  dueOn?: string;
  /** Hva som er endret, for eksempel «Avlyst: Samling 2». */
  detail?: string;
  /** Ny tid og nytt sted ved endret samling, i eget avsnitt. */
  info?: string;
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
      `tilgangen din til ${course} er avsluttet. Kontakt kurslæreren din hvis du mener dette er feil.`,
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
      `det er en endring i samlingene i ${course}.${detail ? ` ${detail}.` : ""} Se tavla i portalen.`,
  },
  missing_reminder: {
    subject: (course) => `Dette gjenstår i ${course}`,
    body: (course, _dueOn, detail) =>
      `du mangler fortsatt noe for å fullføre ${course}.${detail ? ` Det gjelder: ${detail}.` : ""}`,
  },
  // Går ut morgenen etter at fristen gikk ut uten levering.
  deadline_passed: {
    subject: (course) => `Fristen er ute i ${course}`,
    body: (course, dueOn, detail) =>
      `fristen${dueOn ? ` ${dueOn}` : ""} i ${course} gikk ut uten at du leverte.${detail ? ` Det gjelder: ${detail}.` : ""}`,
  },
  // Til kurslæreren, dagen etter en samling der noen mangler oppmøte.
  attendance_reminder: {
    subject: (course) => `Før oppmøte i ${course}`,
    body: (course, dueOn, detail) =>
      `oppmøtet er ikke ført for alle på ${detail ?? "siste samling"}${dueOn ? ` ${dueOn}` : ""} i ${course}. Deltakerne ser ikke riktig status før det er ført.`,
  },
  // Sendes når noen blir satt opp som kurslærer på et kurs.
  teacher_assigned: {
    subject: (course) => `Du er kurslærer på ${course}`,
    body: (course) =>
      `du er satt opp som kurslærer på ${course}. Deltakere, samlinger og program finner du i portalen.`,
  },
  course_moved: {
    subject: (course) => `Du er flyttet til ${course}`,
    body: (course) =>
      `du er flyttet til ${course}. Alt du har gjort, følger med.`,
  },
  // Til både deltakere og kurslærere.
  course_cancelled: {
    subject: (course) => `${course} er avlyst`,
    body: (course) => `${course} er dessverre avlyst.`,
  },
};

/** Én signatur i all e-post fra portalen. */
export const EMAIL_SIGNATURE = [
  "Vennlig hilsen",
  "Norges Golfforbund",
] as const;

export function renderEmail(
  template: NotificationTemplate,
  params: EmailTemplateParams,
): RenderedEmail {
  // PII-minimering: kun disse feltene kan nå e-posten, alt annet ignoreres.
  const {
    firstName,
    courseTitle,
    dueOn,
    detail,
    info,
    actionUrl,
    settingsUrl,
  } = params;
  const copy = COPY[template];
  const lines = [
    `Hei ${firstName},`,
    "",
    copy.body(courseTitle, dueOn, detail),
  ];
  if (info) lines.push("", info);
  if (actionUrl) {
    lines.push("", `Gå til portalen: ${actionUrl}`);
  }
  lines.push("", ...EMAIL_SIGNATURE);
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
    ...EMAIL_SIGNATURE,
  );
  return {
    subject: `${params.courseTitle}: ${params.title}`,
    text: lines.join("\n"),
  };
}

/**
 * Første e-post til en ny deltaker. `login` er null for den som har logget inn
 * før. `reminder`: deltakeren har fått den før, men aldri logget inn.
 */
export function renderWelcomeEmail(
  params: Readonly<{
    firstName: string;
    courseTitle: string;
    portalUrl: string;
    reminder?: boolean;
    login: Readonly<{ email: string; url: string; expiresOn: string }> | null;
  }>,
): RenderedEmail {
  const { login } = params;
  const lines = [
    `Hei ${params.firstName},`,
    "",
    params.reminder
      ? `du er påmeldt ${params.courseTitle}, men har ikke logget inn i portalen ennå. Der finner du pensum, samlinger og krav.`
      : `du er påmeldt ${params.courseTitle}. Pensum, samlinger og krav finner du i portalen for trenerutdanningen.`,
    "",
  ];
  if (login) {
    lines.push(
      "Lag ditt eget passord her:",
      login.url,
      "",
      `Brukernavnet ditt er ${login.email}.`,
      `Lenken virker én gang, fram til ${login.expiresOn}. Er den utløpt, får du en ny på ${new URL("/glemt-passord", params.portalUrl)}.`,
    );
  } else {
    lines.push(
      `Logg inn med samme passord som før: ${new URL("/logg-inn", params.portalUrl)}`,
    );
  }
  lines.push("", ...EMAIL_SIGNATURE);
  return {
    subject: params.reminder
      ? `Husk å logge inn: ${params.courseTitle}`
      : `Velkommen til ${params.courseTitle}`,
    text: lines.join("\n"),
  };
}

/** Til den i klubben som meldte på. Lenken til innlogging er aldri med. */
export function renderWelcomeContactEmail(
  params: Readonly<{
    contactName: string | null;
    courseTitle: string;
    participants: readonly string[];
  }>,
): RenderedEmail {
  return {
    subject: `Påmeldt ${params.courseTitle}`,
    text: [
      params.contactName ? `Hei ${firstNameOf(params.contactName)},` : "Hei,",
      "",
      `disse er påmeldt ${params.courseTitle}:`,
      ...params.participants.map((name) => `- ${name}`),
      "",
      "De har fått hver sin e-post om innlogging. Be dem se i søppelposten hvis den ikke har kommet.",
      "",
      ...EMAIL_SIGNATURE,
    ].join("\n"),
  };
}
