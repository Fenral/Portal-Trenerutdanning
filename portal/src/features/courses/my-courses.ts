import { clampPercentage } from "@/components/ui/Progress";
import { sessionDateLabel } from "@/features/learning/course-timeline";
import { deadlineStatus } from "@/features/learning/deadline-status";

/** Kontaktveien i tomtilstanden. Endres ett sted. */
export const COURSE_SUPPORT_EMAIL = "kurs@golfforbundet.no";

/** «Mine kurs» omdirigerer aldri videre; nås fra tomtilstanden og kurssidene. */
export const MY_COURSES_PATH = "/student/courses";

/** Diplomveggen eier signering og nedlasting; kursvelgeren lenker dit. */
export const DIPLOMA_PATH = "/student/certificates";

/**
 * Hvilket kurs en flate uten kurs i stien handler om.
 *
 * Uten dette valgte loaderne «en av påmeldingene» — med to aktive kurs var
 * svaret bestemt av hvilken rad som tilfeldigvis fikk lavest uuid, og det
 * andre kursets innleveringer, praksis og studieløp var ikke nåbare i det
 * hele tatt. Kursvalget hører hjemme i URL-en, som brødsmula og menyen.
 */
export const COURSE_SCOPE_PARAM = "kurs";

export function withCourseScope(
  href: string,
  courseRunId: string | null | undefined,
): string {
  return courseRunId
    ? `${href}?${COURSE_SCOPE_PARAM}=${encodeURIComponent(courseRunId)}`
    : href;
}

/**
 * ÉN regel for hvilket kurs som er aktivt: kurset i ?kurs= hvis studenten er
 * påmeldt det, ellers det første i identitetens rekkefølge (aktivt før
 * fullført, nyeste kull, så tittel). Skallet (sidefelt, topbar, brukerkort)
 * og sidene bruker samme funksjon, så de kan ikke navngi hvert sitt kurs.
 */
export function resolveActiveCourse<Course extends Readonly<{ id: string }>>(
  courses: readonly Course[],
  requestedCourseRunId: string | null | undefined,
): Course | null {
  return (
    courses.find((course) => course.id === requestedCourseRunId) ??
    courses[0] ??
    null
  );
}

/**
 * En kursavhengig side åpnet uten ?kurs= sendes til samme side MED det
 * aktive kurset i URL-en. Da leser skall og innhold samme parameter, og
 * lenker videre bærer kurset med seg. Øvrige parametre beholdes.
 * Returnerer null når URL-en allerede har kurs, eller studenten ikke har noe.
 */
export function courseScopeRedirect(
  pathname: string,
  query: Readonly<Record<string, string | string[] | undefined>>,
  courses: readonly Readonly<{ id: string }>[],
): string | null {
  if (query[COURSE_SCOPE_PARAM]) return null;
  const active = resolveActiveCourse(courses, null);
  if (!active) return null;
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value === undefined) continue;
    for (const item of Array.isArray(value) ? value : [value]) {
      params.append(key, item);
    }
  }
  params.set(COURSE_SCOPE_PARAM, active.id);
  return `${pathname}?${params.toString()}`;
}

const OSLO_ISO_DATE = new Intl.DateTimeFormat("sv-SE", {
  timeZone: "Europe/Oslo",
});

/** `<time datetime>` skal ha norsk kalenderdato, ikke UTC-dato ved midnatt. */
export function osloIsoDate(value: Date): string {
  return OSLO_ISO_DATE.format(value);
}

export function levelLabel(level: number): string {
  return `Trener ${level}`;
}

export type MyCourseEventKind = "session" | "deadline";

export type MyCourseEvent = Readonly<{
  kind: MyCourseEventKind;
  title: string;
  isoDate: string;
  dateLabel: string;
  /**
   * «pågår» mens en samling er i gang, «forfalt» for en frist som er passert,
   * «snart» innen sju døgn, ellers «kommer». En samling som er i gang er
   * verken passert eller kommende — uten den tilstanden viste kortet
   * «Samling passert» over «Neste samling: Samling 2» på selve samlingsdagen.
   */
  urgency: "overdue" | "ongoing" | "soon" | "upcoming";
}>;

export type MyCourseProgress = Readonly<{
  percentage: number;
  completedCount: number;
  totalCount: number;
}>;

export type MyCourseDiploma = Readonly<{
  certificateNumber: string;
  completedOnLabel: string;
  href: string;
}>;

export type MyCourseCard = Readonly<{
  enrollmentId: string;
  courseRunId: string;
  level: number;
  levelLabel: string;
  title: string;
  /** Sted og periode — kortets kontekstlinje. */
  meta: string;
  status: "active" | "completed";
  href: string;
  nextEvent: MyCourseEvent | null;
  progress: MyCourseProgress;
  diploma: MyCourseDiploma | null;
}>;

export type MyCoursesInput = Readonly<{
  enrollments: readonly Readonly<{
    id: string;
    courseRunId: string;
    status: "active" | "completed";
  }>[];
  runs: readonly Readonly<{
    id: string;
    title: string;
    templateId: string;
    locationName: string | null;
    startsOn: string;
    endsOn: string;
  }>[];
  templates: readonly Readonly<{ id: string; level: number }>[];
  progress: readonly Readonly<{
    enrollmentId: string;
    percentage: number;
    completedRequiredCount: number;
    totalRequiredCount: number;
  }>[];
  sessions: readonly Readonly<{
    courseRunId: string;
    title: string;
    startsAt: string;
    endsAt: string;
  }>[];
  /** Effektiv frist per kurs — overstyring er allerede lagt oppå standard. */
  deadlines: readonly Readonly<{
    courseRunId: string;
    title: string;
    deadline: string;
  }>[];
  certificates: readonly Readonly<{
    enrollmentId: string;
    certificateNumber: string;
    completedOn: string;
  }>[];
}>;

const FULL_DATE = new Intl.DateTimeFormat("nb-NO", {
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: "Europe/Oslo",
});

/** Samme fristregel som resten av portalen (deadlineStatus). */
function urgencyFor(at: Date, now: Date): MyCourseEvent["urgency"] {
  const status = deadlineStatus({ deadline: at, now });
  return status === "overdue" || status === "soon" ? status : "upcoming";
}

export type CourseSessionInput = Readonly<{
  courseRunId: string;
  title: string;
  startsAt: string;
  endsAt: string;
}>;

/**
 * Første samling som ikke er over. Delt av student- og lærervelgeren slik at
 * «neste samling» ikke får to definisjoner.
 */
export function nextSessionEvent(
  courseRunId: string,
  sessions: readonly CourseSessionInput[],
  now: Date,
): MyCourseEvent | null {
  const upcoming = sessions
    .filter(
      (session) =>
        session.courseRunId === courseRunId &&
        new Date(session.endsAt).getTime() >= now.getTime(),
    )
    .sort(
      (left, right) =>
        new Date(left.startsAt).getTime() - new Date(right.startsAt).getTime(),
    )[0];
  if (!upcoming) return null;

  const startsAt = new Date(upcoming.startsAt);
  const endsAt = new Date(upcoming.endsAt);
  return {
    kind: "session",
    title: upcoming.title,
    isoDate: osloIsoDate(startsAt),
    dateLabel: sessionDateLabel(startsAt, endsAt, now),
    // Filteret over har allerede sikret at samlingen ikke er over. Har den
    // startet, pågår den — den er ikke «passert».
    urgency:
      startsAt.getTime() <= now.getTime()
        ? "ongoing"
        : urgencyFor(startsAt, now),
  };
}

/**
 * Neste hendelse er den første av samling og frist på tidsaksen. Forfalte
 * frister blir stående — en frist som har gått er nettopp det studenten må se
 * på inngangssiden — mens samlinger som er over faller bort.
 */
function nextEventFor(
  courseRunId: string,
  input: MyCoursesInput,
  now: Date,
): MyCourseEvent | null {
  const candidates: MyCourseEvent[] = [];

  const session = nextSessionEvent(courseRunId, input.sessions, now);
  if (session) candidates.push(session);

  const deadlines = input.deadlines
    .filter((deadline) => deadline.courseRunId === courseRunId)
    .sort(
      (left, right) =>
        new Date(left.deadline).getTime() - new Date(right.deadline).getTime(),
    );
  const firstDeadline = deadlines[0];
  if (firstDeadline) {
    const at = new Date(firstDeadline.deadline);
    candidates.push({
      kind: "deadline",
      title: firstDeadline.title,
      isoDate: osloIsoDate(at),
      dateLabel: sessionDateLabel(at, at, now),
      urgency: urgencyFor(at, now),
    });
  }

  // Samme dag vinner fristen: den er handlingen studenten må rekke.
  candidates.sort((left, right) => {
    if (left.isoDate !== right.isoDate) {
      return left.isoDate < right.isoDate ? -1 : 1;
    }
    return left.kind === "deadline" ? -1 : 1;
  });
  return candidates[0] ?? null;
}

export function courseMeta(
  run: Readonly<{
    locationName: string | null;
    startsOn: string;
    endsOn: string;
  }>,
  now: Date,
): string {
  const period = sessionDateLabel(
    new Date(`${run.startsOn}T12:00:00Z`),
    new Date(`${run.endsOn}T12:00:00Z`),
    now,
  );
  return run.locationName ? `${run.locationName} · ${period}` : period;
}

/**
 * Setter sammen kursvelgerens kort. Aktive kurs først, sortert på neste
 * hendelse (kurs uten hendelse sist), deretter fullførte, nyest først.
 */
export function buildMyCourses(
  input: MyCoursesInput,
  now: Date,
): readonly MyCourseCard[] {
  const runById = new Map(input.runs.map((run) => [run.id, run]));
  const levelByTemplate = new Map(
    input.templates.map((template) => [template.id, template.level]),
  );
  const progressByEnrollment = new Map(
    input.progress.map((row) => [row.enrollmentId, row]),
  );
  const certificateByEnrollment = new Map(
    input.certificates.map((row) => [row.enrollmentId, row]),
  );

  const cards: { sortAt: number; card: MyCourseCard }[] = [];

  for (const enrollment of input.enrollments) {
    const run = runById.get(enrollment.courseRunId);
    // Kurset kan være skjult av RLS eller slettet; da har vi ikke noe å vise.
    if (!run) continue;

    const level = levelByTemplate.get(run.templateId) ?? 0;
    const progressRow = progressByEnrollment.get(enrollment.id);
    const certificate = certificateByEnrollment.get(enrollment.id);
    const nextEvent =
      enrollment.status === "active" ? nextEventFor(run.id, input, now) : null;

    const card: MyCourseCard = {
      enrollmentId: enrollment.id,
      courseRunId: run.id,
      level,
      levelLabel: level > 0 ? levelLabel(level) : "Kurs",
      title: run.title,
      meta: courseMeta(run, now),
      status: enrollment.status,
      // Kortet åpner kursets Hjem: kursvalget ligger et nivå over Hjem.
      href: withCourseScope("/student", run.id),
      nextEvent,
      progress: {
        percentage: clampPercentage(progressRow?.percentage ?? 0),
        completedCount: progressRow?.completedRequiredCount ?? 0,
        totalCount: progressRow?.totalRequiredCount ?? 0,
      },
      diploma: certificate
        ? {
            certificateNumber: certificate.certificateNumber,
            completedOnLabel: FULL_DATE.format(
              new Date(`${certificate.completedOn}T12:00:00Z`),
            ),
            href: DIPLOMA_PATH,
          }
        : null,
    };

    const eventAt = nextEvent
      ? new Date(`${nextEvent.isoDate}T00:00:00Z`).getTime()
      : Number.MAX_SAFE_INTEGER;
    const completedAt = certificate
      ? -new Date(`${certificate.completedOn}T12:00:00Z`).getTime()
      : Number.MAX_SAFE_INTEGER;

    cards.push({
      sortAt: enrollment.status === "active" ? eventAt : completedAt,
      card,
    });
  }

  return cards
    .sort((left, right) => {
      if (left.card.status !== right.card.status) {
        return left.card.status === "active" ? -1 : 1;
      }
      if (left.sortAt !== right.sortAt) return left.sortAt - right.sortAt;
      return left.card.title.localeCompare(right.card.title, "nb-NO");
    })
    .map((entry) => entry.card);
}

/**
 * Hvor studenten skal etter innlogging når ingen kurs er valgt i URL-en.
 * Nøyaktig ett aktivt kurs: Hjem viser det direkte (null). Flere: Hjem for
 * standardkurset, og byttet gjøres i kursvalget øverst i menyen (Sivert
 * 18.12.2026: ingen «Mine kurs»-side imellom). Ingen aktive, men et fullført:
 * Hjem for det fullførte kurset. Ingen kurs i det hele tatt: «Mine kurs», som
 * forklarer tomtilstanden.
 *
 * Returnerer ALDRI «/student» uten kurs — målet har enten ?kurs= eller er
 * «Mine kurs», som ikke omdirigerer videre. Dermed kan det ikke bli løkke.
 */
export function studentHomeRedirect(
  activeCourseCount: number,
  defaultCourseRunId: string | null,
): string | null {
  if (activeCourseCount === 1) return null;
  // Flere aktive kurs, eller bare fullførte: Hjem for standardkurset. En
  // student som er ferdig, lander dermed på gratulasjonen og diplomet (Sivert
  // 20.12.2026), ikke på en tom «Mine kurs».
  if (defaultCourseRunId && activeCourseCount !== 1) {
    return withCourseScope("/student", defaultCourseRunId);
  }
  return MY_COURSES_PATH;
}
