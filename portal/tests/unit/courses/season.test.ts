import { describe, expect, it } from "vitest";

import {
  courseYearLabel,
  defaultSessions,
  emptyCourseDraft,
  nextSeasonDate,
  nextSeasonDraft,
  nextSeasonTitle,
  shiftDate,
  suggestedTitle,
  withDefaultLocation,
} from "@/features/courses/season";

const weekday = (iso: string) => new Date(`${iso}T12:00:00Z`).getUTCDay();

describe("nextSeasonDate", () => {
  it("flytter til samme ukedag nærmest samme dato neste år", () => {
    // Fredag 22. mai 2026 → fredag 21. mai 2027.
    expect(nextSeasonDate("2026-05-22")).toBe("2027-05-21");
    expect(weekday(nextSeasonDate("2026-05-22"))).toBe(weekday("2026-05-22"));
  });

  it("holder seg innen tre dager fra datoen, også over skuddår", () => {
    for (const date of [
      "2027-03-19",
      "2028-02-29",
      "2026-12-31",
      "2027-01-01",
    ]) {
      const next = nextSeasonDate(date);
      expect(weekday(next)).toBe(weekday(date));
      const sameDate = new Date(
        Date.UTC(
          Number(date.slice(0, 4)) + 1,
          Number(date.slice(5, 7)) - 1,
          Math.min(Number(date.slice(8, 10)), 28),
        ),
      );
      const diff = Math.abs(
        new Date(`${next}T00:00:00Z`).getTime() - sameDate.getTime(),
      );
      expect(diff).toBeLessThanOrEqual(4 * 86_400_000);
    }
  });

  it("gir tom tekst for ugyldig dato", () => {
    expect(nextSeasonDate("")).toBe("");
    expect(nextSeasonDate("2026-13-40")).toBe("");
  });
});

describe("navn og kursår", () => {
  it("øker årstall i tittelen", () => {
    expect(nextSeasonTitle("Trener 3 · 2026–2027")).toBe(
      "Trener 3 · 2027–2028",
    );
    expect(nextSeasonTitle("Trener 1 · Oslo GK")).toBe("Trener 1 · Oslo GK");
  });

  it("viser Trener 3 over to år", () => {
    expect(courseYearLabel("T3", 2027)).toBe("2027–2028");
    expect(courseYearLabel("T1", 2027)).toBe("2027");
  });

  it("foreslår navn fra sted for Trener 1 og fra år ellers", () => {
    expect(suggestedTitle("T1", "Oslo GK", 2027)).toBe("Trener 1 · Oslo GK");
    expect(suggestedTitle("T2", "Elverum", 2027)).toBe("Trener 2 · 2027");
    expect(suggestedTitle("T3", "", 2027)).toBe("Trener 3 · 2027–2028");
  });
});

describe("samlinger per trinn", () => {
  it("gir færre samlinger på Trener 1 enn på Trener 3", () => {
    const t1 = defaultSessions("T1");
    expect(t1).toHaveLength(3);
    expect(t1[1]).toMatchObject({ type: "youth_drive", required: false });
    expect(defaultSessions("T2")).toHaveLength(3);
    expect(defaultSessions("T3")).toHaveLength(6);
  });

  it("fyller sted bare der det er tomt eller fulgte forrige kurssted", () => {
    const sessions = [
      { ...defaultSessions("T2")[0], location: "" },
      { ...defaultSessions("T2")[1], location: "Oslo GK" },
      { ...defaultSessions("T2")[2], location: "Hafjell GK" },
    ];
    expect(
      withDefaultLocation(sessions, "Oslo GK", "Fana GK").map(
        (s) => s.location,
      ),
    ).toEqual(["Fana GK", "Fana GK", "Hafjell GK"]);
  });

  it("starter et tomt utkast på Trener 1 med læringsløp", () => {
    expect(emptyCourseDraft()).toMatchObject({
      templateCode: "T1",
      copyLearningPath: true,
      teacherIds: [],
    });
  });
});

describe("nextSeasonDraft", () => {
  const source = {
    templateCode: "T1" as const,
    title: "Trener 1 · Oslo GK 2026",
    locationName: "Oslo GK",
    startsOn: "2026-05-29",
    endsOn: "2026-09-20",
    teacherIds: ["20000000-0000-4000-8000-000000000001"],
    sessions: [
      {
        title: "Samling 1",
        startsOn: "2026-05-29",
        startsAt: "09:00",
        endsOn: "2026-05-31",
        endsAt: "16:00",
        location: "Oslo GK",
        contact: "Kari Kontakt, 900 00 000",
        type: "regular" as const,
        required: true,
      },
      {
        title: "Ungdomsdriven",
        startsOn: "2026-07-01",
        startsAt: "09:00",
        endsOn: "2026-07-03",
        endsAt: "16:00",
        location: "Hafjell GK",
        contact: null,
        type: "youth_drive" as const,
        required: false,
      },
    ],
  };

  it("kopierer trinn, sted, kursleder og flytter samlingene ett år", () => {
    const draft = nextSeasonDraft(source, new Set(["Oslo GK"]));
    expect(draft).toMatchObject({
      templateCode: "T1",
      title: "Trener 1 · Oslo GK 2027",
      locationKey: "Oslo GK",
      locationName: "",
      startsOn: "2027-05-28",
      teacherIds: source.teacherIds,
    });
    expect(draft.endsOn).toBe(
      shiftDate("2026-09-20", "2026-05-29", "2027-05-28"),
    );
    expect(draft.sessions[0]).toMatchObject({
      startsOn: "2027-05-28",
      endsOn: "2027-05-30",
      startsAt: "09:00",
      contact: "Kari Kontakt, 900 00 000",
    });
    expect(draft.sessions[1]).toMatchObject({
      type: "youth_drive",
      required: false,
      location: "Hafjell GK",
    });
    expect(weekday(draft.sessions[1].startsOn)).toBe(weekday("2026-07-01"));
  });

  it("legger stedet som fritekst når det ikke er i registeret", () => {
    const draft = nextSeasonDraft(source, new Set());
    expect(draft.locationKey).toBe("");
    expect(draft.locationName).toBe("Oslo GK");
  });
});
