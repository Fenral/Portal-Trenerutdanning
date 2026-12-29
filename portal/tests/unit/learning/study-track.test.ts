import { describe, expect, it } from "vitest";

import { buildStudyTrack } from "@/features/learning/study-track";

const now = new Date("2026-09-03T10:00:00Z");

const sessions = [
  {
    id: "s1",
    title: "Samling 1",
    startsAt: new Date("2026-02-15T08:00:00Z"),
    endsAt: new Date("2026-02-15T16:00:00Z"),
    locationText: "Losby GK",
  },
  {
    id: "s2",
    title: "Samling 2",
    startsAt: new Date("2026-11-10T08:00:00Z"),
    endsAt: new Date("2026-11-10T16:00:00Z"),
    locationText: null,
  },
];

describe("buildStudyTrack", () => {
  it("legger samlinger på hovedlinjen med sted og dato", () => {
    const track = buildStudyTrack({ sessions, requirements: [], now });

    expect(track.nodes.map((node) => node.title)).toEqual([
      "Samling 1",
      "Samling 2",
      "Fullført kurs",
    ]);
    expect(track.nodes[0].subtitle).toBe("Losby GK");
    expect(track.nodes[0].state).toBe("done");
    // Briefen krever at neste samling fremheves, ikke bare «kommer».
    expect(track.nodes[1].state).toBe("current");
    // Sluttmålet ligger lenger fram og skal ikke stjele fremhevingen.
    expect(track.nodes[2].state).toBe("upcoming");
  });

  it("avslutter alltid linjen med et synlig sluttmål", () => {
    const track = buildStudyTrack({ sessions: [], requirements: [], now });

    expect(track.nodes).toHaveLength(1);
    expect(track.nodes[0].kind).toBe("goal");
  });

  it("henger frister som flagg etter riktig samling", () => {
    const track = buildStudyTrack({
      sessions,
      requirements: [
        {
          id: "a1",
          title: "Refleksjonsnotat",
          kind: "deadline" as const,
          date: new Date("2026-03-01T22:00:00Z"),
          href: "/student/assignments/a1",
          state: "upcoming" as const,
        },
      ],
      now,
    });

    expect(track.flags).toHaveLength(1);
    expect(track.flags[0].afterNodeIndex).toBe(0);
  });

  it("plasserer flagg etter dato mellom samlingene, og på egne rader", () => {
    const flag = (id: string, date: string) => ({
      id,
      title: id,
      kind: "deadline" as const,
      date: new Date(date),
      href: `/student/assignments/${id}`,
      state: "upcoming" as const,
    });
    const track = buildStudyTrack({
      sessions,
      requirements: [
        flag("tidlig", "2026-02-20T22:00:00Z"),
        flag("midt", "2026-06-28T22:00:00Z"),
      ],
      now,
    });

    // Rett etter samlingen holdes flagget unna teksten under noden.
    expect(track.flags[0].position).toBe(0.36);
    expect(track.flags[1].position).toBeCloseTo(0.5, 1);
    // Det første ligger dypest, så stilken går klar av teksten til det neste.
    expect(track.flags.map((item) => item.lane)).toEqual([1, 0]);
  });

  it("legger flagg i nabomellomrom på hver sin rad når de står tett", () => {
    // Tidslinjen skaleres til kortets bredde, så et flagg er omtrent én
    // kolonne bredt. To flagg under én kolonne fra hverandre ville kollidert
    // selv om de hører til hvert sitt mellomrom.
    const flag = (id: string, date: string) => ({
      id,
      title: id,
      kind: "deadline" as const,
      date: new Date(date),
      href: `/student/assignments/${id}`,
      state: "upcoming" as const,
    });
    const track = buildStudyTrack({
      sessions: [
        ...sessions,
        {
          id: "s3",
          title: "Samling 3",
          startsAt: new Date("2027-03-10T08:00:00Z"),
          endsAt: new Date("2027-03-10T16:00:00Z"),
          locationText: null,
        },
      ],
      requirements: [
        flag("sent", "2026-11-01T22:00:00Z"),
        flag("tidlig", "2026-11-20T22:00:00Z"),
        flag("langt-unna", "2027-02-20T22:00:00Z"),
      ],
      now,
    });

    expect(track.flags.map((item) => item.afterNodeIndex)).toEqual([0, 1, 1]);
    // 0,64 rekker akkurat ikke bort til 1,36. 1,36 må under 1,64.
    expect(track.flags.map((item) => item.lane)).toEqual([0, 1, 0]);
  });

  it("sprer flagg som ellers ville stått oppå hverandre", () => {
    const flag = (id: string, date: string) => ({
      id,
      title: id,
      kind: "deadline" as const,
      date: new Date(date),
      href: `/student/assignments/${id}`,
      state: "upcoming" as const,
    });
    // Etter siste samling finnes ingen neste dato å regne mot, så begge
    // ville fått 0,5 og stilken til det nederste gått gjennom teksten.
    const track = buildStudyTrack({
      sessions,
      requirements: [
        flag("sent-1", "2027-09-30T22:00:00Z"),
        flag("sent-2", "2027-11-01T22:00:00Z"),
      ],
      now,
    });

    expect(track.flags.map((item) => item.position)).toEqual([0.36, 0.64]);
  });

  it("lar aldri en stilk gå gjennom teksten til et annet flagg", () => {
    const day = 86_400_000;
    const start = now.getTime();
    const track = buildStudyTrack({
      sessions: [0, 60, 120, 180].map((offset, index) => ({
        id: `s${index}`,
        title: `Samling ${index + 1}`,
        startsAt: new Date(start + offset * day),
        endsAt: new Date(start + (offset + 1) * day),
        locationText: null,
      })),
      requirements: [5, 20, 30, 55, 70, 100, 130, 170, 200].map((offset) => ({
        id: `f${offset}`,
        kind: "deadline" as const,
        title: `Frist ${offset}`,
        date: new Date(start + offset * day),
        href: "/student",
        state: "upcoming" as const,
      })),
      now,
    });

    const flags = track.flags.map((item) => ({
      x: item.afterNodeIndex + item.position,
      lane: item.lane,
    }));
    for (const text of flags) {
      for (const stem of flags) {
        // Teksten dekker 0,68 kolonner til høyre for sin egen stilk.
        if (stem.x > text.x && stem.x < text.x + 0.68) {
          expect(stem.lane).toBeLessThan(text.lane);
        }
      }
    }
  });

  it("plasserer et krav før første samling utenfor linjen", () => {
    const track = buildStudyTrack({
      sessions,
      requirements: [
        {
          id: "m1",
          title: "E-læring",
          kind: "milestone" as const,
          date: new Date("2026-01-05T10:00:00Z"),
          href: "/student/courses/x/activities/m1",
          state: "done" as const,
        },
      ],
      now,
    });

    expect(track.flags[0].afterNodeIndex).toBe(-1);
  });

  it("teller hvor langt studenten er kommet på linjen", () => {
    const track = buildStudyTrack({ sessions, requirements: [], now });

    // Samling 1 er passert, Samling 2 og sluttmålet gjenstår.
    expect(track.nowIndex).toBe(1);
  });

  it("foreslår ikke innsendt arbeid som neste handling", () => {
    // Arbeidskravet er levert og ligger til vurdering. Da er ballen hos
    // læreren, og studenten skal ikke bli bedt om å gjøre det igjen.
    const track = buildStudyTrack({
      sessions,
      requirements: [
        {
          id: "levert",
          title: "Arbeidskrav 1",
          kind: "deadline" as const,
          date: new Date("2026-11-05T23:59:00Z"),
          href: "/student/assignments/a1",
          state: "pending_review" as const,
        },
      ],
      now,
    });

    expect(track.nextLabel).not.toContain("Arbeidskrav 1");
    expect(track.nextLabel).toContain("Samling 2");
  });

  it("navngir neste element med dato, for skjermlesere og for øyet", () => {
    const track = buildStudyTrack({ sessions, requirements: [], now });

    expect(track.nextLabel).toContain("Samling 2");
    expect(track.nextLabel).toContain("10. nov.");
  });

  it("sorterer flagg kronologisk", () => {
    const track = buildStudyTrack({
      sessions,
      requirements: [
        {
          id: "b",
          title: "Senere",
          kind: "deadline" as const,
          date: new Date("2026-05-01T10:00:00Z"),
          href: "/b",
          state: "upcoming" as const,
        },
        {
          id: "a",
          title: "Tidligere",
          kind: "deadline" as const,
          date: new Date("2026-03-01T10:00:00Z"),
          href: "/a",
          state: "upcoming" as const,
        },
      ],
      now,
    });

    expect(track.flags.map((flag) => flag.id)).toEqual(["a", "b"]);
  });

  it("tar med krav uten dato som egen gruppe, ikke på tidsaksen", () => {
    const track = buildStudyTrack({
      sessions,
      requirements: [
        {
          id: "p1",
          title: "Praksistimer",
          kind: "practice" as const,
          date: null,
          href: "/student/practice",
          state: "upcoming" as const,
        },
      ],
      now,
    });

    expect(track.flags).toHaveLength(0);
    expect(track.undated.map((item) => item.id)).toEqual(["p1"]);
  });

  it("viser e-læringsmilepæler uten dato eksplisitt, aldri med oppfunnet dato", () => {
    const track = buildStudyTrack({
      sessions,
      requirements: [
        {
          id: "m1",
          title: "E-læring modul 2",
          kind: "milestone" as const,
          date: null,
          href: "/student/courses/x/activities/m1",
          state: "upcoming" as const,
        },
      ],
      now,
    });

    // Ikke på tidsaksen, og med en ærlig etikett i stedet for en utledet dato.
    expect(track.flags).toHaveLength(0);
    expect(track.undated).toHaveLength(1);
    expect(track.undated[0].dateLabel).toBe("Uten frist");
  });

  it("lar sluttmålet følge fullføringsporten, ikke aktivitetssummen", () => {
    // Kun avholdte samlinger: fullføringen avgjøres av porten, ikke av løpet.
    const pastSessions = [sessions[0]];
    const notCompleted = buildStudyTrack({
      sessions: pastSessions,
      requirements: [],
      now,
      completed: false,
    });
    const completed = buildStudyTrack({
      sessions: pastSessions,
      requirements: [],
      now,
      completed: true,
    });

    const goalBefore = notCompleted.nodes.at(-1)!;
    const goalAfter = completed.nodes.at(-1)!;
    expect(goalBefore.state).not.toBe("done");
    expect(goalBefore.dateLabel).toBe("Målet");
    expect(goalAfter.state).toBe("done");
    expect(goalAfter.dateLabel).toBe("Oppnådd");
  });

  it("viser datoen for målet og dagene til neste samling", () => {
    const track = buildStudyTrack({
      sessions: [
        {
          id: "neste",
          title: "Samling 1",
          startsAt: new Date("2027-02-05T08:00:00Z"),
          endsAt: new Date("2027-02-07T15:00:00Z"),
          locationText: null,
        },
      ],
      requirements: [],
      now: new Date("2026-12-29T20:00:00Z"),
      goalDate: new Date("2027-11-15T22:00:00Z"),
    });
    expect(track.nodes[0]).toMatchObject({ state: "current", daysUntil: 38 });
    expect(track.nodes.at(-1)?.dateLabel).toBe("15. nov. 2027");
  });

  it("beholder hakemerket på sluttmålet når kurset fullføres før siste samling", () => {
    // Oppmøteterskelen kan være nådd etter samling 1 av 2: målet er done,
    // men en samling ligger fortsatt fram i tid. «Nå» skal peke på den
    // samlingen — ikke overskrive målets ✓ med «current».
    const track = buildStudyTrack({
      sessions,
      requirements: [],
      now,
      completed: true,
    });

    expect(track.nodes.at(-1)!.state).toBe("done");
    expect(track.nodes[1].state).toBe("current");
    expect(track.nowIndex).toBe(1);
  });
});

describe("buildStudyTrack: «Neste» og «Nå» peker aldri bakover", () => {
  it("foreslår ikke en passert frist som neste", () => {
    const track = buildStudyTrack({
      sessions,
      requirements: [
        {
          id: "gammel",
          title: "Arbeidskrav 1",
          kind: "deadline" as const,
          date: new Date("2026-08-30T21:59:00Z"),
          href: "/student/assignments/a1",
          state: "overdue" as const,
        },
      ],
      now,
    });

    expect(track.nextLabel).not.toContain("Arbeidskrav 1");
    expect(track.nextLabel).toContain("Samling 2");
  });

  it("markerer ikke målstreken som «current» når alle samlinger er over", () => {
    const after = new Date("2026-12-01T10:00:00Z");
    const track = buildStudyTrack({ sessions, requirements: [], now: after });

    expect(track.nodes.at(-1)?.state).toBe("upcoming");
    expect(track.nodes.some((node) => node.state === "current")).toBe(false);
    expect(track.nextLabel).toBeNull();
  });

  it("skiller pågående samling fra neste", () => {
    const during = new Date("2026-11-10T10:00:00Z");
    const ongoing = buildStudyTrack({
      sessions,
      requirements: [],
      now: during,
    });
    const before = buildStudyTrack({ sessions, requirements: [], now });

    expect(ongoing.nodes[1].state).toBe("current");
    expect(ongoing.nodes[1].ongoing).toBe(true);
    expect(before.nodes[1].state).toBe("current");
    expect(before.nodes[1].ongoing).toBe(false);
  });
});
