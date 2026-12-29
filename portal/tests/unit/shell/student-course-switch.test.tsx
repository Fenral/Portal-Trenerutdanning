import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

let pathname = "/student/practice";
let search = "kurs=t2";

vi.mock("next/navigation", () => ({
  usePathname: () => pathname,
  useSearchParams: () => new URLSearchParams(search),
}));

import {
  StudentShell,
  switchCourseHref,
} from "@/components/shell/StudentShell";

afterEach(cleanup);

const courses = [
  { id: "t1", title: "Trener 1 · Fana GK" },
  { id: "t2", title: "Trener 2 · 2026" },
  { id: "t3", title: "Trener 3 · 2026–2027" },
];

describe("switchCourseHref", () => {
  it("blir på samme del av portalen for kursbaserte sider", () => {
    expect(switchCourseHref("/student/practice", "t3")).toBe(
      "/student/practice?kurs=t3",
    );
    expect(switchCourseHref("/student/studielop", "t1")).toBe(
      "/student/studielop?kurs=t1",
    );
  });

  it("blir på Hjem, som viser valgt kurs", () => {
    expect(switchCourseHref("/student", "t1")).toBe("/student?kurs=t1");
  });

  it("går til læringsløpet fra sider uten kurskontekst", () => {
    expect(switchCourseHref("/student/courses/t2", "t1")).toBe(
      "/student/studieplan?kurs=t1",
    );
    expect(switchCourseHref("/student/messages", "t3")).toBe(
      "/student/studieplan?kurs=t3",
    );
  });
});

describe("kursbytteren i sidefeltet", () => {
  it("lister alle kursene, med det valgte markert, når studenten har flere", () => {
    pathname = "/student/practice";
    search = "kurs=t2";
    render(
      <StudentShell courses={courses} userName="Henrik Aas">
        <p>innhold</p>
      </StudentShell>,
    );
    const chooser = screen.getByRole("navigation", { name: "Kursvalg" });
    expect(chooser).toBeTruthy();
    expect(
      screen
        .getByRole("link", { name: "Trener 2 · 2026" })
        .getAttribute("aria-current"),
    ).toBe("true");
    // Ingen egen «Mine kurs»-lenke: kursene står rett i menyen.
    expect(screen.queryByRole("link", { name: "Mine kurs" })).toBeNull();
    expect(
      screen
        .getByRole("link", { name: "Trener 1 · Fana GK" })
        .getAttribute("href"),
    ).toBe("/student/practice?kurs=t1");
    expect(
      screen
        .getByRole("link", { name: "Trener 3 · 2026–2027" })
        .getAttribute("href"),
    ).toBe("/student/practice?kurs=t3");
  });

  it("viser ingen bytter med bare ett kurs", () => {
    render(
      <StudentShell courses={courses.slice(0, 1)} userName="Marius">
        <p>innhold</p>
      </StudentShell>,
    );
    expect(screen.queryByRole("navigation", { name: "Kursvalg" })).toBeNull();
    expect(screen.getAllByText(courses[0].title).length).toBeGreaterThan(0);
  });
});
