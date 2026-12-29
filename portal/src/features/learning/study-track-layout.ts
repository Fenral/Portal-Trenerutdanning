/**
 * Plasseringen på den vannrette tidslinja.
 *
 * Valgt av Sivert 29.12.2026 («Tett fortid»): samlingene som er gjennomført
 * står små og tett sammen, og resten av linja går til det som kommer. Jo flere
 * frister mellom to samlinger, desto lengre blir mellomrommet.
 *
 * Alle mål her er andeler (0–1) av linjas bredde. Loddrett (mobil) brukes bare
 * rekkefølgen og hva som er kompakt.
 */
import type { TrackFlag, TrackNode } from "./study-track";

export type PlacedNode = Readonly<{
  node: TrackNode;
  x: number;
  compact: boolean;
}>;

export type PlacedTrackFlag = Readonly<{
  flag: TrackFlag;
  x: number;
  /** Rad under linja, valgt slik at ingen stilk går gjennom en tekst. */
  lane: number;
  width: number;
  /** Ferdig og passert: bare et merke på linja, med teksten ved hover. */
  compact: boolean;
}>;

export type TrackSegment = Readonly<{
  id: string;
  /** null for strekningen etter «I dag», som ikke starter i en samling. */
  node: PlacedNode | null;
  from: number;
  to: number;
  filled: boolean;
  flags: readonly PlacedTrackFlag[];
  /** «I dag» står i starten av denne strekningen. */
  today: boolean;
}>;

export type StudyTrackLayout = Readonly<{
  segments: readonly TrackSegment[];
  rows: number;
  /** Bredden teksten under en samling kan bruke uten å treffe en stilk. */
  bodyWidth: number;
}>;

/** Smaleste linje i vannrett visning (78rem uten meny og marger), i piksler. */
const REFERENCE_WIDTH = 950;
/** Bredden en fristtekst helst vil ha, og det minste den kan leses på. */
export const FLAG_WIDTH = 124 / REFERENCE_WIDTH;
export const FLAG_MIN_WIDTH = 88 / REFERENCE_WIDTH;
const TEXT_GAP = 6 / REFERENCE_WIDTH;

// Avstander i samme enhet; hele løpet skaleres til linjas bredde etterpå.
const EDGE = 0.36;
const EDGE_COMPACT = 0.2;
const PAST_GAP = 0.42;
const PAST_MARK = 0.1;
const FUTURE_GAP = 0.8;
/** Skiltet over neste samling er bredere enn en dato. */
const SIGN_EDGE = 0.56;
const SIGN_GAP = 1.06;
const FLAG_MARGIN = 0.4;
const FLAG_STEP = 0.6;
/** «I dag» går klar av datoen før og skiltet over neste samling. */
const TODAY_BEFORE = 0.34;
const TODAY_AFTER = 0.56;
const TODAY_FLAG = 0.2;
/** Korte løp strekkes etter «I dag», så fortiden er like tett der. */
const MIN_LENGTH = 4.4;

export function layoutStudyTrack(
  track: Readonly<{
    nodes: readonly TrackNode[];
    flags: readonly TrackFlag[];
    nowIndex: number;
  }>,
  now: Date,
): StudyTrackLayout {
  const { nodes, flags, nowIndex } = track;
  // Er hele løpet ferdig, finnes det ikke noe som trenger plassen.
  const finished = nowIndex >= nodes.length;
  // Under en samling sier skiltet «Denne samlingen», og før den første
  // samlingen er det ikke noe bak «I dag».
  const showToday =
    nowIndex > 0 && !finished && nodes[nowIndex].ongoing !== true;
  const isPast = (flag: TrackFlag) =>
    flag.dateIso !== null && Date.parse(flag.dateIso) < now.getTime();

  const compactNode = (index: number) => !finished && index < nowIndex;
  const compactFlag = (flag: TrackFlag) =>
    !finished &&
    flag.state === "done" &&
    isPast(flag) &&
    flag.afterNodeIndex >= 0 &&
    flag.afterNodeIndex < nowIndex;

  type Draft = { flag: TrackFlag; at: number; compact: boolean };
  type DraftSegment = Omit<TrackSegment, "flags" | "node"> & {
    nodeIndex: number | null;
    flags: Draft[];
  };

  const drafts: DraftSegment[] = [];
  const nodeAt: number[] = [];
  let cursor = 0;

  /** Legger fristene etter hverandre fra `start` og gir plassen til den siste. */
  const spread = (items: readonly TrackFlag[], start: number, out: Draft[]) => {
    items.forEach((flag, index) =>
      out.push({ flag, at: start + index * FLAG_STEP, compact: false }),
    );
    return start + Math.max(0, items.length - 1) * FLAG_STEP;
  };

  const lead = flags.filter((flag) => flag.afterNodeIndex === -1);
  if (lead.length > 0) {
    const out: Draft[] = [];
    const last = spread(lead, 0.04, out);
    const to = last + FLAG_MARGIN + 0.1;
    drafts.push({
      id: "lead",
      nodeIndex: null,
      from: 0,
      to,
      filled: nowIndex > 0,
      flags: out,
      today: false,
    });
    cursor = to;
  } else {
    cursor = compactNode(0) ? EDGE_COMPACT : nowIndex === 0 ? SIGN_EDGE : EDGE;
  }

  nodes.forEach((node, index) => {
    const from = cursor;
    nodeAt.push(from);
    const own = flags.filter((flag) => flag.afterNodeIndex === index);
    const marks = own.filter(compactFlag);
    const visible = own.filter((flag) => !compactFlag(flag));
    const out: Draft[] = [];
    const base = {
      id: node.id,
      nodeIndex: index,
      from,
      filled: node.state === "done",
      flags: out,
      today: false,
    };

    if (index === nodes.length - 1) {
      // Målet er siste punkt; frister henger alltid etter en samling.
      drafts.push({ ...base, to: from });
      cursor = from + EDGE;
      return;
    }

    const placeMarks = (start: number, end: number) =>
      marks.forEach((flag, position) =>
        out.push({
          flag,
          at: start + ((end - start) * (position + 1)) / (marks.length + 1),
          compact: true,
        }),
      );

    if (showToday && index === nowIndex - 1) {
      const before = visible.filter(isPast);
      const after = visible.filter((flag) => !isPast(flag));
      const markSpace = marks.length * PAST_MARK;
      const today = before.length
        ? spread(before, from + FLAG_MARGIN + markSpace, out) + TODAY_FLAG
        : from + TODAY_BEFORE + markSpace;
      placeMarks(from + 0.08, from + TODAY_BEFORE + markSpace - 0.04);
      drafts.push({ ...base, to: today });

      const ahead: Draft[] = [];
      const last = after.length
        ? spread(after, today + TODAY_FLAG, ahead) + FLAG_MARGIN
        : today;
      const to = Math.max(last, today + TODAY_AFTER);
      drafts.push({
        id: "today",
        nodeIndex: null,
        from: today,
        to,
        filled: false,
        flags: ahead,
        today: true,
      });
      cursor = to;
      return;
    }

    const least = node.state === "current" ? SIGN_GAP : FUTURE_GAP;
    let gap: number;
    if (compactNode(index) && visible.length === 0) {
      gap = PAST_GAP + Math.max(0, marks.length - 1) * PAST_MARK;
    } else if (visible.length > 1) {
      gap =
        2 * FLAG_MARGIN +
        (visible.length - 1) * FLAG_STEP +
        marks.length * PAST_MARK;
      spread(visible, from + FLAG_MARGIN + marks.length * PAST_MARK, out);
    } else {
      gap = least + marks.length * PAST_MARK;
      // Én frist står der datoen faktisk hører hjemme.
      const [only] = visible;
      if (only) {
        const at = Math.min(
          gap - FLAG_MARGIN,
          Math.max(FLAG_MARGIN + marks.length * PAST_MARK, only.position * gap),
        );
        out.push({ flag: only, at: from + at, compact: false });
      }
    }
    placeMarks(
      from,
      visible.length
        ? from + FLAG_MARGIN + marks.length * PAST_MARK
        : from + gap,
    );
    drafts.push({ ...base, to: from + gap });
    cursor = from + gap;
  });

  const today = drafts.find((segment) => segment.today)?.from ?? cursor;
  const goal = nodeAt[nodeAt.length - 1];
  const stretch =
    goal > today
      ? Math.max(1, (MIN_LENGTH - EDGE - today) / (goal - today))
      : 1;
  const scale = 1 / (today + (goal - today) * stretch + EDGE);
  const place = (value: number) =>
    scale * (value <= today ? value : today + (value - today) * stretch);

  const placed = placeInLanes(
    drafts
      .flatMap((segment) => segment.flags)
      .map((draft) => ({ ...draft, at: place(draft.at) })),
  );

  return {
    segments: drafts.map(({ nodeIndex, from, to, flags: own, ...segment }) => ({
      ...segment,
      from: place(from),
      to: place(to),
      node:
        nodeIndex === null
          ? null
          : {
              node: nodes[nodeIndex],
              x: place(nodeAt[nodeIndex]),
              compact: compactNode(nodeIndex),
            },
      flags: own
        .map((draft) => placed.get(draft.flag)!)
        .sort(
          (left, right) =>
            Date.parse(left.flag.dateIso ?? "") -
              Date.parse(right.flag.dateIso ?? "") || left.x - right.x,
        ),
    })),
    rows: [...placed.values()].reduce(
      (most, item) => (item.compact ? most : Math.max(most, item.lane + 1)),
      0,
    ),
    bodyWidth: 2 * (FLAG_MARGIN - 0.04) * scale,
  };
}

/**
 * Stilken går fra linja ned til fristen, og teksten står til høyre for den.
 * En tekst må derfor verken ligge på rad med en annen tekst den når bort til,
 * eller krysses av stilken til en dypere frist. Kommer en slik stilk, gjøres
 * teksten smalere så lenge den fortsatt kan leses; ellers går den dypere.
 */
function placeInLanes(
  drafts: readonly { flag: TrackFlag; at: number; compact: boolean }[],
): Map<TrackFlag, PlacedTrackFlag> {
  const result = new Map<TrackFlag, PlacedTrackFlag>();
  const right: PlacedTrackFlag[] = [];

  [...drafts]
    .sort((a, b) => b.at - a.at)
    .forEach(({ flag, at, compact }) => {
      if (compact) {
        result.set(flag, { flag, x: at, lane: 0, width: 0, compact });
        return;
      }
      // Teksten skal heller ikke gå ut av linja på høyre side.
      const room = Math.max(FLAG_MIN_WIDTH, Math.min(FLAG_WIDTH, 1 - at));
      let lane = 0;
      let width = room;
      for (; ; lane += 1) {
        const near = right.filter((other) => other.x - at < room + TEXT_GAP);
        if (near.some((other) => other.lane === lane)) continue;
        const stem = near
          .filter((other) => other.lane > lane)
          .reduce((least, other) => Math.min(least, other.x - at), Infinity);
        width = Math.min(room, stem - TEXT_GAP);
        if (width >= FLAG_MIN_WIDTH) break;
      }
      const item = { flag, x: at, lane, width, compact };
      right.push(item);
      result.set(flag, item);
    });

  return result;
}
