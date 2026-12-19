import { describe, expect, it } from "vitest";

import {
  courseScopeRedirect,
  resolveActiveCourse,
} from "@/features/courses/my-courses";

const courses = [
  { id: "t2", title: "Trener 2 · Fana GK" },
  { id: "t1", title: "Trener 1 · Fana GK" },
  { id: "t3", title: "Trener 3 · Fana GK" },
];

describe("resolveActiveCourse", () => {
  it("bruker kurset i URL-en når studenten er påmeldt det", () => {
    expect(resolveActiveCourse(courses, "t3")?.id).toBe("t3");
  });

  it("faller tilbake på første kurs i identitetens rekkefølge, ikke alfabetisk", () => {
    expect(resolveActiveCourse(courses, null)?.id).toBe("t2");
    expect(resolveActiveCourse(courses, "ukjent")?.id).toBe("t2");
  });

  it("gir null uten kurs", () => {
    expect(resolveActiveCourse([], "t1")).toBeNull();
  });
});

describe("courseScopeRedirect", () => {
  it("legger til det aktive kurset når ?kurs= mangler", () => {
    expect(courseScopeRedirect("/student/studieplan", {}, courses)).toBe(
      "/student/studieplan?kurs=t2",
    );
  });

  it("beholder øvrige parametre", () => {
    expect(
      courseScopeRedirect(
        "/student/practice",
        { notice: "entry-added", krav: "k1", tom: undefined },
        courses,
      ),
    ).toBe("/student/practice?notice=entry-added&krav=k1&kurs=t2");
  });

  it("omdirigerer ikke når kurset allerede står i URL-en", () => {
    expect(
      courseScopeRedirect("/student/studielop", { kurs: "t1" }, courses),
    ).toBeNull();
  });

  it("omdirigerer ikke en student uten kurs", () => {
    expect(courseScopeRedirect("/student/assignments", {}, [])).toBeNull();
  });
});
