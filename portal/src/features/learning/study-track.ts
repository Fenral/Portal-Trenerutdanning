/**
 * Studieløpet: hele kurset som én tidslinje.
 *
 * Formen følger briefen i docs/specs/studieoversikt-brief.md: samlingene er
 * hovedmilepæler PÅ linjen, alt annet henger som flagg UNDER den, og løpet
 * ender i et synlig sluttmål. Skillet er ikke dekorativt — en samling er et
 * sted du møter opp, et arbeidskrav er noe du leverer, og studenten leser dem
 * forskjellig.
 */

import { sessionPageHref } from "./session-pages";

export type TrackState =
  | "done"
  | "pending_review"
  | "revision_required"
  | "failed"
  | "current"
  | "upcoming"
  | "overdue";

export type TrackNode = Readonly<{
  id: string;
  kind: "session" | "goal";
  title: string;
  dateLabel: string;
  /** Sted for samlinger; briefen krever at det er synlig på linjen. */
  subtitle: string | null;
  href: string;
  state: TrackState;
  /** Samlingen pågår akkurat nå (startet, ikke avsluttet). Bare da står «Nå». */
  ongoing?: boolean;
  /** Hele dager til samlingen starter; bare for den neste. */
  daysUntil?: number;
}>;

export type TrackFlag = Readonly<{
  id: string;
  kind: "deadline" | "practice" | "milestone";
  title: string;
  /** F.eks. «45 timer» — kravets omfang, når det finnes i databasen. */
  detail: string | null;
  dateLabel: string;
  /** Fristen som ISO-tid (null = uten frist). Hjem regner «haster» av den. */
  dateIso: string | null;
  href: string;
  state: TrackState;
  /** Indeks på noden flagget henger etter; -1 = før første samling. */
  afterNodeIndex: number;
  /**
   * Hvor langt mellom noden og den neste flagget står, 0–1. Holdes mellom
   * 0,36 og 0,64 så stilken går klar av teksten under samlingene.
   */
  position: number;
  /** Rad under linjen, valgt slik at ingen stilk går gjennom en tekst. */
  lane: number;
}>;

export type StudyTrackView = Readonly<{
  nodes: readonly TrackNode[];
  flags: readonly TrackFlag[];
  /** Krav uten dato — ekte del av løpet, men ikke på tidsaksen. */
  undated: readonly TrackFlag[];
  /** Antall noder som ligger bak «nå». */
  nowIndex: number;
  todayLabel: string;
  nextLabel: string | null;
}>;

export type TrackSessionInput = Readonly<{
  id: string;
  title: string;
  startsAt: Date;
  endsAt: Date;
  locationText: string | null;
}>;

export type TrackRequirementInput = Readonly<{
  id: string;
  title: string;
  kind: TrackFlag["kind"];
  detail?: string | null;
  /** null = løpende krav uten frist. */
  date: Date | null;
  href: string;
  state: TrackState;
}>;

const DAY_MONTH = new Intl.DateTimeFormat("nb-NO", {
  day: "numeric",
  month: "short",
  timeZone: "Europe/Oslo",
});

const DAY_MONTH_YEAR = new Intl.DateTimeFormat("nb-NO", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "Europe/Oslo",
});

const FULL_DATE = new Intl.DateTimeFormat("nb-NO", {
  day: "numeric",
  month: "long",
  timeZone: "Europe/Oslo",
});

const YEAR = new Intl.DateTimeFormat("nb-NO", {
  year: "numeric",
  timeZone: "Europe/Oslo",
});

/** Årstall vises bare når det avviker fra året vi står i. */
function dateLabel(date: Date, reference: Date): string {
  return YEAR.format(date) === YEAR.format(reference)
    ? DAY_MONTH.format(date)
    : DAY_MONTH_YEAR.format(date);
}

const ISO_DAY = new Intl.DateTimeFormat("sv-SE", {
  timeZone: "Europe/Oslo",
});

/** Hele kalenderdager i norsk tid: i morgen kl. 09 er alltid én dag. */
function calendarDaysBetween(from: Date, to: Date): number {
  const day = (date: Date) => Date.parse(`${ISO_DAY.format(date)}T00:00:00Z`);
  return Math.round((day(to) - day(from)) / 86_400_000);
}

/** Flagg holdes så langt fra samlingene at stilken går klar av teksten der. */
const FLAG_MIN = 0.36;
const FLAG_MAX = 0.64;
/**
 * Bredden på et flagg, i kolonner. Teksten står til høyre for stilken.
 * Samme tall som i StudyTrack.module.css (.placed).
 */
const FLAG_WIDTH = 0.7;

export function buildStudyTrack(
  input: Readonly<{
    sessions: readonly TrackSessionInput[];
    requirements: readonly TrackRequirementInput[];
    now: Date;
    /**
     * Sluttmålet er nådd kun når den faktiske fullføringsporten sier det
     * (enrollments.status = «completed», satt av try_complete_enrollment
     * som også krever oppmøteterskelen) — aldri av aktivitetssummen alene.
     */
    completed?: boolean;
    sessionHref?: (sessionId: string) => string;
    goalHref?: string;
    /** Datoen alt skal være fullført; står over «Fullført kurs». */
    goalDate?: Date | null;
  }>,
): StudyTrackView {
  const { sessions, requirements, now, completed = false } = input;
  const sessionHref =
    input.sessionHref ?? ((id: string) => sessionPageHref(id));

  const ordered = [...sessions].sort(
    (left, right) => left.startsAt.getTime() - right.startsAt.getTime(),
  );

  const nodes: TrackNode[] = ordered.map((session) => ({
    id: `session-${session.id}`,
    kind: "session" as const,
    title: session.title,
    dateLabel: dateLabel(session.startsAt, now),
    subtitle: session.locationText,
    href: sessionHref(session.id),
    state: session.endsAt.getTime() < now.getTime() ? "done" : "upcoming",
    ongoing:
      session.startsAt.getTime() <= now.getTime() &&
      session.endsAt.getTime() >= now.getTime(),
  }));

  // Løpet skal ha en synlig målstrek, også før noen samlinger finnes.
  nodes.push({
    id: "goal",
    kind: "goal",
    title: "Fullført kurs",
    dateLabel: completed
      ? "Oppnådd"
      : input.goalDate
        ? dateLabel(input.goalDate, now)
        : "Målet",
    // `completed` speiler fullføringsporten i databasen (oppmøte + sluttkrav),
    // så «Oppnådd» her betyr at kurset faktisk er fullført.
    subtitle: completed
      ? "Alle sluttkrav er oppfylt"
      : "Diplom når alt er godkjent",
    href: input.goalHref ?? "/student",
    state: completed ? "done" : "upcoming",
  });

  // «Nå» er første node som ikke er gjennomført — ikke antall done-noder.
  // Forskjellen betyr noe når kurset fullføres FØR siste samling: da er
  // målnoden done mens en samling fortsatt er upcoming, og en ren telling
  // ville pekt «current» på målet og overskrevet hakemerket (SOL-funn).
  const firstOpenIndex = nodes.findIndex((node) => node.state !== "done");
  const nowIndex = firstOpenIndex === -1 ? nodes.length : firstOpenIndex;

  // Neste node markeres «current» slik at øyet og aria-current peker likt.
  // Bare en samling som pågår eller kommer kan være «current»: målstreken
  // har ingen dato, og etter siste samling skal den ikke stå som «Nå».
  if (nowIndex < nodes.length && nodes[nowIndex].kind === "session") {
    nodes[nowIndex] = {
      ...nodes[nowIndex],
      state: "current",
      daysUntil: calendarDaysBetween(now, ordered[nowIndex].startsAt),
    };
  }

  const dated = requirements
    .filter((requirement) => requirement.date !== null)
    .sort((left, right) => left.date!.getTime() - right.date!.getTime());

  const flags: TrackFlag[] = dated.map((requirement) => {
    const date = requirement.date as Date;
    // Flagget henger etter den siste samlingen som starter før fristen.
    let afterNodeIndex = -1;
    ordered.forEach((session, index) => {
      if (session.startsAt.getTime() <= date.getTime()) afterNodeIndex = index;
    });

    // Plassering mellom samlingene etter dato, som i en ekte tidsakse.
    const from = ordered[afterNodeIndex]?.startsAt.getTime();
    const to = ordered[afterNodeIndex + 1]?.startsAt.getTime();
    const raw =
      from !== undefined && to !== undefined && to > from
        ? (date.getTime() - from) / (to - from)
        : 0.5;

    return {
      id: requirement.id,
      kind: requirement.kind,
      title: requirement.title,
      detail: requirement.detail ?? null,
      dateLabel: dateLabel(date, now),
      dateIso: date.toISOString(),
      href: requirement.href,
      state: requirement.state,
      afterNodeIndex,
      position: Math.min(FLAG_MAX, Math.max(FLAG_MIN, raw)),
      lane: 0,
    };
  });

  // Flagg som havner (nesten) på samme sted i et mellomrom spres utover i
  // datorekkefølge, så stilkene kan skilles fra hverandre.
  const byGap = new Map<number, number[]>();
  flags.forEach((flag, index) => {
    byGap.set(flag.afterNodeIndex, [
      ...(byGap.get(flag.afterNodeIndex) ?? []),
      index,
    ]);
  });
  for (const indexes of byGap.values()) {
    if (indexes.length < 2) continue;
    const crowded = indexes.some((index, i) =>
      indexes
        .slice(i + 1)
        .some(
          (other) =>
            Math.abs(flags[index].position - flags[other].position) < 0.09,
        ),
    );
    if (!crowded) continue;
    indexes.forEach((index, i) => {
      flags[index] = {
        ...flags[index],
        position: FLAG_MIN + ((FLAG_MAX - FLAG_MIN) * i) / (indexes.length - 1),
      };
    });
  }

  // Stilkene går fra linja og helt ned til flagget, og teksten står til høyre
  // for stilken. Et flagg må derfor ligge dypere enn alle flagg teksten rekker
  // bort til på høyre side; da krysser ingen stilk en tekst. Radene fordeles
  // over hele løpet, fra høyre mot venstre.
  const placed: { x: number; lane: number }[] = [];
  flags
    .map((flag, index) => ({ index, x: flag.afterNodeIndex + flag.position }))
    .sort((a, b) => b.x - a.x || b.index - a.index)
    .forEach(({ index, x }) => {
      const lane = placed
        .filter((other) => other.x - x < FLAG_WIDTH)
        .reduce((deepest, other) => Math.max(deepest, other.lane + 1), 0);
      placed.push({ x, lane });
      flags[index] = { ...flags[index], lane };
    });

  const undated: TrackFlag[] = requirements
    .filter((requirement) => requirement.date === null)
    .map((requirement) => ({
      id: requirement.id,
      kind: requirement.kind,
      title: requirement.title,
      detail: requirement.detail ?? null,
      dateLabel: "Uten frist",
      dateIso: null,
      href: requirement.href,
      state: requirement.state,
      afterNodeIndex: -1,
      position: 0.5,
      lane: 0,
    }));

  // «Neste» må se på hele løpet. En frist 10. september blir borte hvis vi
  // bare ser på samlinger og neste samling er 20. september.
  const upcomingDated: { at: number; label: string; href: string }[] = [];
  ordered.forEach((session, index) => {
    if (nodes[index].state !== "done") {
      upcomingDated.push({
        at: session.startsAt.getTime(),
        label: `${nodes[index].title} ${nodes[index].dateLabel}`,
        href: nodes[index].href,
      });
    }
  });
  for (const requirement of dated) {
    // «done» er ferdig, «pending_review» ligger hos læreren, og «failed» kan
    // ikke leveres på nytt før læreren gjenåpner. Ingen av dem er studentens
    // neste handling; å foreslå dem ville pekt på arbeid studenten enten har
    // levert eller ikke får levert.
    if (
      requirement.state === "done" ||
      requirement.state === "pending_review" ||
      requirement.state === "failed"
    )
      continue;
    // «Neste» peker aldri bakover: en passert frist er «Utløpt», ikke neste.
    if ((requirement.date as Date).getTime() < now.getTime()) continue;
    upcomingDated.push({
      at: (requirement.date as Date).getTime(),
      label: `${requirement.title} ${dateLabel(requirement.date as Date, now)}`,
      href: requirement.href,
    });
  }
  upcomingDated.sort((left, right) => left.at - right.at);

  return {
    nodes,
    flags,
    undated,
    nowIndex,
    todayLabel: FULL_DATE.format(now),
    nextLabel: upcomingDated[0]?.label ?? null,
  };
}
