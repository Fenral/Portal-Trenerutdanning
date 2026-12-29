import { describe, expect, it } from "vitest";

import {
  buildStudyTrack,
  type TrackState,
} from "@/features/learning/study-track";
import {
  FLAG_MIN_WIDTH,
  layoutStudyTrack,
} from "@/features/learning/study-track-layout";

const day = 86_400_000;
const now = new Date("2026-12-29T10:00:00Z");
const at = (offset: number) => new Date(now.getTime() + offset * day);

function layout(
  sessionDays: readonly number[],
  deadlines: readonly (readonly [number, TrackState?])[] = [],
  completed = false,
) {
  const track = buildStudyTrack({
    sessions: sessionDays.map((offset, index) => ({
      id: `s${index + 1}`,
      title: `Samling ${index + 1}`,
      startsAt: at(offset),
      endsAt: at(offset + 0.5),
      locationText: null,
    })),
    requirements: deadlines.map(([offset, state = "upcoming"]) => ({
      id: `f${offset}`,
      kind: "deadline" as const,
      title: `Frist ${offset}`,
      date: at(offset),
      href: "/student",
      state,
    })),
    now,
    completed,
  });
  const result = layoutStudyTrack(track, now);
  return {
    ...result,
    nodes: result.segments.flatMap(({ node }) => (node ? [node] : [])),
    flags: result.segments.flatMap((segment) => segment.flags),
    today: result.segments.find((segment) => segment.today),
  };
}

// Selma på Trener 3: fire samlinger bak seg, to igjen, fem frister.
const selma = () =>
  layout([-319, -291, -235, -102, 38, 80], [[53], [62], [290], [307], [321]]);

describe("layoutStudyTrack", () => {
  it("setter ferdige samlinger tett og gir plassen til det som kommer", () => {
    const { nodes, today } = selma();

    expect(nodes.map((node) => node.compact)).toEqual([
      true,
      true,
      true,
      true,
      false,
      false,
      false,
    ]);
    const past = nodes[1].x - nodes[0].x;
    expect(nodes[5].x - nodes[4].x).toBeGreaterThan(past * 2);
    // Tre frister på slutten får mer plass enn to.
    expect(nodes[6].x - nodes[5].x).toBeGreaterThan(nodes[5].x - nodes[4].x);
    // To tredeler av linja ligger foran «I dag».
    expect(today!.from).toBeLessThan(0.34);
  });

  it("setter «I dag» mellom siste ferdige og neste samling", () => {
    const { nodes, today } = selma();

    expect(today!.from).toBeGreaterThan(nodes[3].x);
    expect(today!.from).toBeLessThan(nodes[4].x);
    expect(today!.filled).toBe(false);
  });

  it("holder frister før og etter i dag på hver sin side", () => {
    const { flags, today } = layout([-60, 60], [[-10, "overdue"], [20]]);

    expect(flags[0].x).toBeLessThan(today!.from);
    expect(flags[1].x).toBeGreaterThan(today!.from);
  });

  it("viser ikke «I dag» før start, under en samling eller når alt er ferdig", () => {
    expect(layout([10, 40]).today).toBeUndefined();
    expect(layout([-40, -0.2, 40]).today).toBeUndefined();
    expect(layout([-40, -20], [], true).today).toBeUndefined();
  });

  it("trenger ikke flere enn tre rader for et vanlig Trener 3-løp", () => {
    const deadlines = [[250], [370], [385], [600], [615], [630]] as const;

    expect(selma().rows).toBeLessThanOrEqual(3);
    expect(
      layout([40, 70, 130, 200, 360, 400], deadlines).rows,
    ).toBeLessThanOrEqual(3);
  });

  it("komprimerer ikke et løp som er helt ferdig", () => {
    expect(
      layout([-40, -20], [], true).nodes.some((node) => node.compact),
    ).toBe(false);
  });

  it("gjør bare ferdige, passerte frister til merker på linja", () => {
    const { flags } = layout(
      [-90, -60, 30],
      [
        [-80, "done"],
        [-70, "revision_required"],
        [40, "done"],
      ],
    );

    expect(flags.map((flag) => flag.compact)).toEqual([true, false, false]);
  });

  it.each([
    ["Selma", selma],
    [
      "tett med frister",
      () =>
        layout(
          [0.1, 60, 120, 180],
          [[5], [20], [30], [55], [70], [100], [130], [170], [200]],
        ),
    ],
    ["frister før første samling", () => layout([30, 60], [[5], [10], [45]])],
  ])("lar ingen stilk eller tekst krysse en annen tekst: %s", (_, build) => {
    const { flags, nodes, segments } = build();

    for (const text of flags) {
      expect(text.width).toBeGreaterThanOrEqual(FLAG_MIN_WIDTH);
      for (const stem of flags) {
        if (stem.x > text.x && stem.x < text.x + text.width) {
          expect(stem.lane).toBeLessThan(text.lane);
        }
      }
    }
    // Alt ligger på linja, i rekkefølge.
    const order = segments.flatMap(({ from, to }) => [from, to]);
    expect(order).toEqual([...order].sort((a, b) => a - b));
    expect(nodes.at(-1)!.x).toBeLessThan(1);
  });
});
