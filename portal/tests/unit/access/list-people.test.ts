import { describe, expect, it } from "vitest";

import {
  intersectIds,
  loginStatusByProfile,
  parsePeopleFilter,
  peopleFilterHref,
  safeSearchTerm,
} from "@/features/access/accounts/list-people";

const courseId = "0b8a7c1e-1234-4abc-9def-0123456789ab";

describe("parsePeopleFilter", () => {
  it("leser søk, kurs, rolle, innlogging og side", () => {
    expect(
      parsePeopleFilter({
        q: "  Fana  ",
        kurs: courseId,
        rolle: "kurslaerer",
        innlogging: "mangler",
        side: "3",
      }),
    ).toEqual({
      query: "Fana",
      courseRunId: courseId,
      role: "kurslaerer",
      login: "mangler",
      page: 3,
    });
  });

  it("ignorerer ukjente og ugyldige verdier", () => {
    expect(
      parsePeopleFilter({
        kurs: "ikke-en-id",
        rolle: "toString",
        innlogging: "alle",
        side: "-2",
      }),
    ).toEqual({ query: "", courseRunId: "", role: "", login: "", page: 1 });
  });

  it("tar første verdi når en parameter står flere ganger", () => {
    expect(parsePeopleFilter({ q: ["a", "b"] }).query).toBe("a");
  });
});

describe("peopleFilterHref", () => {
  const filter = parsePeopleFilter({ q: "ola", rolle: "admin", side: "2" });

  it("beholder filteret ved bytte av side", () => {
    expect(peopleFilterHref(filter, { page: 3 })).toBe(
      "/admin/brukere?q=ola&rolle=admin&side=3",
    );
  });

  it("utelater side 1 og tomme filtre", () => {
    expect(peopleFilterHref(parsePeopleFilter({}))).toBe("/admin/brukere");
    expect(peopleFilterHref(filter, { page: 1 })).toBe(
      "/admin/brukere?q=ola&rolle=admin",
    );
  });
});

describe("safeSearchTerm", () => {
  it("fjerner tegn som bryter PostgREST-filteret, men beholder e-post", () => {
    expect(safeSearchTerm("ola.nordmann@golf.no")).toBe("ola.nordmann@golf.no");
    expect(safeSearchTerm("a,b(c)%_*")).toBe("a b c");
  });
});

describe("loginStatusByProfile", () => {
  it("regner én aktiv konto som innlogging, ellers sperret", () => {
    const status = loginStatusByProfile([
      { profile_id: "a", is_active: false },
      { profile_id: "a", is_active: true },
      { profile_id: "b", is_active: false },
      { profile_id: "c", is_active: true },
      { profile_id: "c", is_active: false },
    ]);
    expect(Object.fromEntries(status)).toEqual({
      a: "active",
      b: "blocked",
      c: "active",
    });
  });
});

describe("intersectIds", () => {
  it("returnerer null når ingen krav gjelder", () => {
    expect(intersectIds([null, null])).toBeNull();
  });

  it("snitter alle krav som er i bruk", () => {
    expect(
      intersectIds([new Set(["a", "b", "c"]), null, new Set(["b", "c", "d"])]),
    ).toEqual(new Set(["b", "c"]));
  });
});
