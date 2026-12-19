import { describe, expect, it } from "vitest";

import {
  osloTimestamp,
  parseCourseDraft,
  validateCourseDraft,
} from "@/features/courses/create-from-draft";
import { emptyCourseDraft, type CourseDraft } from "@/features/courses/season";
import type { RegisteredLocation } from "@/features/locations/register";

const register: RegisteredLocation[] = [
  {
    name: "Oslo GK",
    address: "Bogstadveien 1",
    lat: 59.95,
    lng: 10.68,
    levels: ["T1"],
  },
];

function draft(patch: Partial<CourseDraft> = {}): CourseDraft {
  const base = emptyCourseDraft("T1");
  return {
    ...base,
    title: "Trener 1 · Oslo GK",
    locationKey: "Oslo GK",
    startsOn: "2027-05-28",
    endsOn: "2027-09-19",
    sessions: [
      { ...base.sessions[0], startsOn: "2027-05-28", endsOn: "2027-05-30" },
      base.sessions[1],
      { ...base.sessions[2], startsOn: "2027-09-18", endsOn: "2027-09-19" },
    ],
    ...patch,
  };
}

describe("validateCourseDraft", () => {
  it("tar kursår fra startdatoen og hopper over samlinger uten dato", () => {
    const result = validateCourseDraft(draft(), register);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.input.startYear).toBe(2027);
    expect(result.input.sessions).toBe(2);
    expect(result.input.sessionPlan[0].startsAt).toBe(
      "2027-05-28T09:00:00+02:00",
    );
    expect(result.input.leadProfileId).toBeUndefined();
  });

  it("henter adresse og koordinater fra kursstedregisteret", () => {
    const result = validateCourseDraft(draft(), register);
    expect(result.ok && result.location).toEqual({
      name: "Oslo GK",
      address: "Bogstadveien 1",
      lat: 59.95,
      lng: 10.68,
    });
  });

  it("godtar et nytt sted skrevet inn for hånd, uten adresse", () => {
    const result = validateCourseDraft(
      draft({ locationKey: "", locationName: "Ny Golfklubb" }),
      register,
    );
    expect(result.ok && result.location).toEqual({
      name: "Ny Golfklubb",
      address: null,
      lat: null,
      lng: null,
    });
  });

  it("krever kurssted på Trener 1", () => {
    expect(
      validateCourseDraft(
        draft({ locationKey: "", locationName: " " }),
        register,
      ),
    ).toEqual({ ok: false, message: "Trener 1 trenger et kurssted." });
  });

  it("avviser et sted som ikke finnes i registeret", () => {
    const result = validateCourseDraft(
      draft({ locationKey: "Borte GK" }),
      register,
    );
    expect(result.ok).toBe(false);
  });

  it("krever minst én samling med dato", () => {
    const base = emptyCourseDraft("T2");
    const result = validateCourseDraft(
      draft({ templateCode: "T2", sessions: base.sessions }),
      register,
    );
    expect(result).toEqual({
      ok: false,
      message: "Legg inn dato på minst én samling.",
    });
  });

  it("navngir samlingen som slutter før den starter", () => {
    const base = draft();
    const result = validateCourseDraft(
      {
        ...base,
        sessions: [{ ...base.sessions[0], endsOn: "2027-05-27" }],
      },
      register,
    );
    expect(result).toEqual({
      ok: false,
      message: "Samling 1 slutter før den starter.",
    });
  });
});

describe("parseCourseDraft", () => {
  it("leser JSON fra skjemaet og avviser søppel", () => {
    expect(parseCourseDraft(JSON.stringify(draft()))).toMatchObject({
      templateCode: "T1",
    });
    expect(parseCourseDraft("{")).toBeNull();
    expect(parseCourseDraft(JSON.stringify({ templateCode: "T9" }))).toBeNull();
  });
});

describe("osloTimestamp", () => {
  it("bruker vintertid og sommertid", () => {
    expect(osloTimestamp("2027-01-22", "13:00")).toBe(
      "2027-01-22T13:00:00+01:00",
    );
    expect(osloTimestamp("2027-06-09", "")).toBe("2027-06-09T09:00:00+02:00");
  });
});
