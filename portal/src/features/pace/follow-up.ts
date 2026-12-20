import type { StatusTone } from "@/components/ui/Status";
import { ATTENDANCE_REQUIREMENT_RATIO } from "@/features/attendance/percentage";
import { countLabel } from "@/lib/plural";

/**
 * Lærerens oppfølgingssignal per deltaker — ÉN ren funksjon.
 *
 * Det gamle signalet sammenlignet progresjon med en lineær plan og ga rødt
 * ved første utløpte frist. I demokullet ble 19 av 21 «Må følges opp», og en
 * deltaker med 77 % progresjon og 100 % oppmøte var «Litt bak». Et signal
 * som treffer nesten alle, hjelper ingen.
 *
 * Nå bygger signalet bare på konkrete grunner læreren kan forklare og gjøre
 * noe med, og hver grunn vises ved siden av merket:
 *
 * - Oppmøte under 80 % av samlingene som er ført (kravet for å bestå).
 * - Frister som er gått ut uten levering (innlevering eller praksis).
 * - Praksistimer langt bak når praksisfristen nærmer seg.
 * - Progresjon langt bak kursets tempoplan (bare der læreren har lagt én)
 *   OG minst 20 prosentpoeng bak resten av kullet. Ligger nesten hele kullet
 *   bak planen, sier det noe om planen; da merkes bare de som skiller seg ut.
 *
 * «Må følges opp» krever en grunn som truer gjennomføringen: oppmøte under
 * kravet over flere samlinger, eller en frist som har vært ute i over en uke.
 * Alt annet er «Litt bak» — noe å holde øye med, ikke ringe om.
 */

export type FollowUpLevel = "ok" | "watch" | "followUp";

export type FollowUpReasonKind =
  "attendance" | "overdue" | "practice" | "progress";

export type FollowUpReason = Readonly<{
  kind: FollowUpReasonKind;
  level: Exclude<FollowUpLevel, "ok">;
  /** Kort tekst ved siden av merket, f.eks. «Oppmøte 60 %». */
  text: string;
  /** Lengre forklaring til verktøytips og skjermleser, uten punktum. */
  detail: string;
  /** Vekt innen samme nivå; høyere er alvorligere. */
  weight: number;
}>;

export type FollowUpSignal = Readonly<{
  level: FollowUpLevel;
  label: string;
  tone: StatusTone;
  reasons: readonly FollowUpReason[];
  /** Sorteringsnøkkel: høyere er alvorligere. */
  severity: number;
}>;

export type FollowUpDeadline = Readonly<{
  title: string;
  /** ISO-tidspunkt for fristen som gjelder deltakeren. */
  deadline: string;
}>;

export type FollowUpPractice = Readonly<{
  title: string;
  requiredMinutes: number;
  loggedMinutes: number;
  /** Praksisfrist som dato (YYYY-MM-DD), eller null uten frist. */
  deadlineOn: string | null;
}>;

export type FollowUpInput = Readonly<{
  attendance: Readonly<{
    /** Råforhold oppmøtt/planlagt for samlingene som er ført. */
    rawRatio: number;
    displayPercentage: number;
    recordedSessionCount: number;
  }>;
  /** Påkrevde leveranser med utløpt frist, uten levering som venter. */
  overdueDeadlines: readonly FollowUpDeadline[];
  /** Påkrevde praksisaktiviteter som ikke er fullført. */
  practice: readonly FollowUpPractice[];
  /** Kun når kurset har tempoplan med milepæler. */
  plan: Readonly<{
    actual: number;
    recommended: number;
    redLag: number;
    /**
     * Median progresjon i kullet (samme kurs). Ligger det meste av kullet
     * bak planen, er det planen som er for streng, ikke deltakerne; da
     * merkes bare de som også ligger klart bak de andre.
     */
    cohortMedian?: number | null;
  }> | null;
  now: Date;
}>;

const DAY_MS = 24 * 60 * 60 * 1000;
/** En frist som har vært ute lenger enn dette, er ikke lenger en glipp. */
export const OVERDUE_GRACE_DAYS = 7;
/** Så nær praksisfristen ser vi etter etterslep. */
const PRACTICE_WINDOW_DAYS = 28;
/** Så mange prosentpoeng bak kullets median før progresjon er en grunn. */
export const COHORT_LAG = 20;
/** Under denne andelen av timene innen vinduet regnes som langt bak. */
const PRACTICE_BEHIND_RATIO = 0.5;

const LEVEL_RANK: Readonly<Record<FollowUpLevel, number>> = {
  ok: 0,
  watch: 1,
  followUp: 2,
};

const LEVEL_PRESENTATION: Readonly<
  Record<FollowUpLevel, Readonly<{ label: string; tone: StatusTone }>>
> = {
  ok: { label: "I rute", tone: "success" },
  watch: { label: "Litt bak", tone: "warning" },
  followUp: { label: "Må følges opp", tone: "error" },
};

const dateFormatter = new Intl.DateTimeFormat("nb-NO", {
  day: "numeric",
  month: "short",
  timeZone: "Europe/Oslo",
});

function hours(minutes: number): string {
  return `${Math.floor(minutes / 60)}`;
}

/** Praksisfristen er en dato; den gjelder ut dagen. */
function endOfDate(date: string): number {
  return new Date(`${date}T23:59:59Z`).getTime();
}

function attendanceReason(
  attendance: FollowUpInput["attendance"],
): FollowUpReason | null {
  if (attendance.recordedSessionCount === 0) return null;
  if (attendance.rawRatio >= ATTENDANCE_REQUIREMENT_RATIO) return null;
  const percent = attendance.displayPercentage;
  return {
    kind: "attendance",
    // Én ført samling er for lite til å si noe sikkert om kravet.
    level: attendance.recordedSessionCount >= 2 ? "followUp" : "watch",
    text: `Oppmøte ${percent} %`,
    detail: `Oppmøte ${percent} % av ${countLabel(
      attendance.recordedSessionCount,
      "ført samling",
      "førte samlinger",
    )}, kravet er 80 %`,
    weight: 100 - percent,
  };
}

function overdueReason(
  deadlines: readonly FollowUpDeadline[],
  now: Date,
): FollowUpReason | null {
  if (deadlines.length === 0) return null;
  const daysOverdue = deadlines.map((item) =>
    Math.floor((now.getTime() - new Date(item.deadline).getTime()) / DAY_MS),
  );
  const longest = Math.max(...daysOverdue);
  const sorted = [...deadlines].sort(
    (left, right) =>
      new Date(left.deadline).getTime() - new Date(right.deadline).getTime(),
  );
  return {
    kind: "overdue",
    level: longest > OVERDUE_GRACE_DAYS ? "followUp" : "watch",
    text: countLabel(deadlines.length, "frist utløpt", "frister utløpt"),
    detail: `Frist utløpt: ${sorted
      .map(
        (item) =>
          `${item.title} (${dateFormatter.format(new Date(item.deadline))})`,
      )
      .join(", ")}`,
    weight: deadlines.length * 10 + Math.min(longest, 60),
  };
}

function practiceReason(
  practice: readonly FollowUpPractice[],
  now: Date,
): FollowUpReason | null {
  const behind = practice.filter((item) => {
    if (item.deadlineOn === null || item.requiredMinutes <= 0) return false;
    const daysLeft = (endOfDate(item.deadlineOn) - now.getTime()) / DAY_MS;
    // Utløpt praksisfrist telles som utløpt frist, ikke her.
    if (daysLeft < 0 || daysLeft > PRACTICE_WINDOW_DAYS) return false;
    return item.loggedMinutes < item.requiredMinutes * PRACTICE_BEHIND_RATIO;
  });
  const worst = behind.sort(
    (left, right) =>
      left.loggedMinutes / left.requiredMinutes -
      right.loggedMinutes / right.requiredMinutes,
  )[0];
  if (!worst) return null;
  return {
    kind: "practice",
    level: "watch",
    text: `Praksis ${hours(worst.loggedMinutes)} av ${hours(worst.requiredMinutes)} t`,
    detail: `${worst.title}: ${hours(worst.loggedMinutes)} av ${hours(
      worst.requiredMinutes,
    )} timer ført, frist ${dateFormatter.format(new Date(`${worst.deadlineOn}T12:00:00Z`))}`,
    weight: Math.round((1 - worst.loggedMinutes / worst.requiredMinutes) * 50),
  };
}

function progressReason(plan: FollowUpInput["plan"]): FollowUpReason | null {
  if (!plan) return null;
  const actual = Math.round(plan.actual);
  const recommended = Math.round(plan.recommended);
  if (plan.recommended - plan.actual <= plan.redLag) return null;
  if (
    plan.cohortMedian !== undefined &&
    plan.cohortMedian !== null &&
    plan.cohortMedian - plan.actual < COHORT_LAG
  ) {
    return null;
  }
  return {
    kind: "progress",
    level: "watch",
    text: `Progresjon ${actual} %, plan ${recommended} %`,
    detail: `Progresjon ${actual} % mot ${recommended} % i kursets tempoplan`,
    weight: Math.round(plan.recommended - plan.actual),
  };
}

/** Utløpte praksisfrister uten fullføring er utløpte frister som alle andre. */
export function overduePracticeDeadlines(
  practice: readonly FollowUpPractice[],
  now: Date,
): FollowUpDeadline[] {
  return practice
    .filter(
      (item) =>
        item.deadlineOn !== null &&
        item.loggedMinutes < item.requiredMinutes &&
        endOfDate(item.deadlineOn) < now.getTime(),
    )
    .map((item) => ({
      title: item.title,
      deadline: `${item.deadlineOn}T23:59:59Z`,
    }));
}

export function followUpSignal(input: FollowUpInput): FollowUpSignal {
  const reasons = [
    attendanceReason(input.attendance),
    overdueReason(input.overdueDeadlines, input.now),
    practiceReason(input.practice, input.now),
    progressReason(input.plan),
  ]
    .filter((reason): reason is FollowUpReason => reason !== null)
    .sort(
      (left, right) =>
        LEVEL_RANK[right.level] - LEVEL_RANK[left.level] ||
        right.weight - left.weight,
    );

  const level = reasons.reduce<FollowUpLevel>(
    (current, reason) =>
      LEVEL_RANK[reason.level] > LEVEL_RANK[current] ? reason.level : current,
    "ok",
  );
  const weightSum = reasons.reduce((sum, reason) => sum + reason.weight, 0);

  return {
    level,
    ...LEVEL_PRESENTATION[level],
    reasons,
    severity: LEVEL_RANK[level] * 10_000 + weightSum,
  };
}

/** Signal for en deltaker vi ikke har data for: ingen påstand. */
export const NO_FOLLOW_UP_SIGNAL: FollowUpSignal = followUpSignal({
  attendance: { rawRatio: 1, displayPercentage: 100, recordedSessionCount: 0 },
  overdueDeadlines: [],
  practice: [],
  plan: null,
  now: new Date(0),
});
