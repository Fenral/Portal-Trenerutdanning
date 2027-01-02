import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

let pathname = "/student/sessions";
let search = "kurs=t2";

vi.mock("next/navigation", () => ({
  usePathname: () => pathname,
  useSearchParams: () => new URLSearchParams(search),
}));

vi.mock("@/features/access/sign-out", () => ({
  signOutAction: async () => undefined,
}));

import { AdminShell } from "@/components/shell/AdminShell";
import { splitMobileNavigation } from "@/components/shell/MobileNav";
import { StudentShell } from "@/components/shell/StudentShell";
import { TeacherShell } from "@/components/shell/TeacherShell";

afterEach(cleanup);

const courses = [
  { id: "t1", title: "Trener 1 · Fana GK", level: 1 },
  { id: "t2", title: "Trener 2 · 2026", level: 2 },
];

/** Fanelinjen er den siste «Hovedmeny»-navigasjonen (sidefeltet er først). */
function tabBar() {
  const menus = screen.getAllByRole("navigation", { name: "Hovedmeny" });
  return menus[menus.length - 1];
}

function tabLabels() {
  return within(tabBar())
    .getAllByRole("listitem")
    .map((item) => item.textContent?.trim());
}

describe("splitMobileNavigation", () => {
  const items = ["A", "B", "C", "D", "E", "F"];

  it("tar fanene i oppgitt rekkefølge og legger resten i «Mer»", () => {
    expect(
      splitMobileNavigation(items, ["E", "A", "C", "B"], (item) => item),
    ).toEqual({ primary: ["E", "A", "C", "B"], more: ["D", "F"] });
  });

  it("fyller opp med neste punkter når noen fanepunkter mangler", () => {
    expect(
      splitMobileNavigation(["B", "X", "Y"], ["A", "B"], (i) => i),
    ).toEqual({ primary: ["B", "X", "Y"], more: [] });
  });
});

describe("mobilnavigasjonen", () => {
  it("student: fire faner pluss «Mer», og aktiv side i «Mer» vises på knappen", () => {
    pathname = "/student/sessions";
    search = "kurs=t2";
    render(
      <StudentShell courses={courses} demoMode userName="Henrik Aas">
        <p>innhold</p>
      </StudentShell>,
    );
    expect(tabLabels()).toEqual([
      "Hjem",
      "Læringsløp",
      "Praksis",
      "Eksamen",
      "Mer, du er på Samlinger",
    ]);
    const more = within(tabBar()).getByRole("button", { name: /Mer/ });
    expect(more.getAttribute("aria-haspopup")).toBe("dialog");
    expect(more.getAttribute("aria-expanded")).toBe("false");

    fireEvent.click(more);
    expect(more.getAttribute("aria-expanded")).toBe("true");
    const sheet = screen.getByRole("navigation", {
      name: "Flere sider",
      hidden: true,
    });
    const current = within(sheet).getByRole("link", {
      name: "Samlinger",
      hidden: true,
    });
    expect(current.getAttribute("aria-current")).toBe("page");
    // Demobytteren og Logg ut ligger i arket, ikke i toppfeltet.
    expect(
      screen.getAllByRole("navigation", {
        name: "Bytt demovisning",
        hidden: true,
      }).length,
    ).toBeGreaterThan(0);
  });

  it("student: tidslinja har sitt eget menypunkt rett etter Læringsløp", () => {
    pathname = "/student/studielop";
    search = "kurs=t2";
    render(
      <StudentShell courses={courses} userName="Henrik Aas">
        <p>innhold</p>
      </StudentShell>,
    );
    const [sidebar] = screen.getAllByRole("navigation", { name: "Hovedmeny" });
    const links = within(sidebar).getAllByRole("link");
    const labels = links.map((link) => link.textContent?.trim());
    const index = labels.indexOf("Tidslinje");
    expect(labels[index - 1]).toBe("Læringsløp");
    expect(links[index].getAttribute("href")).toBe(
      "/student/studielop?kurs=t2",
    );
    expect(links[index].getAttribute("aria-current")).toBe("page");
    expect(links[index - 1].getAttribute("aria-current")).toBeNull();
    // Pensum er en del av Læringsløp, ikke et eget punkt (Sivert 29.12.2026).
    expect(labels).not.toContain("Pensum");
  });

  it.each([
    "/student/studieplan",
    "/student/quiz/q1",
    "/student/courses/t2/activities/a1",
  ])("student: Læringsløp er aktivt på %s", (path) => {
    pathname = path;
    search = "";
    render(
      <StudentShell courses={courses} userName="Henrik Aas">
        <p>innhold</p>
      </StudentShell>,
    );
    expect(
      within(tabBar())
        .getByRole("link", { name: "Læringsløp" })
        .getAttribute("aria-current"),
    ).toBe("page");
  });

  it("student: kursbytteren i toppfeltet er et mål for velkomstguiden", () => {
    pathname = "/student/practice";
    search = "kurs=t2";
    const { container } = render(
      <StudentShell courses={courses} userName="Henrik Aas">
        <p>innhold</p>
      </StudentShell>,
    );
    const button = container.querySelector('button[data-guide="kursvalg"]');
    expect(button?.textContent).toContain("Trener 2 · 2026");
    // Fanene bærer samme guide-mål som sidefeltet.
    expect(
      within(tabBar())
        .getByRole("link", { name: "Praksis" })
        .getAttribute("data-guide"),
    ).toBe("Praksis");
  });

  it("demo: nivåvalget i «Mer»-arket markerer kurset som vises", () => {
    pathname = "/student";
    search = "kurs=t2";
    const { container } = render(
      <StudentShell courses={courses} demoMode userName="Henrik Aas">
        <p>innhold</p>
      </StudentShell>,
    );
    fireEvent.click(within(tabBar()).getByRole("button", { name: /^Mer/ }));
    const switcher = container.querySelector<HTMLElement>(
      'dialog nav[aria-label="Bytt demovisning"]',
    );
    expect(switcher).not.toBeNull();
    const links = within(switcher!);
    expect(links.getByText("Trener 2").getAttribute("aria-current")).toBe(
      "true",
    );
    expect(links.getByText("Trener 1").getAttribute("href")).toBe(
      "/test-login?as=student-marius",
    );
  });

  it("student på Trener 1: ingen Eksamen i menyen, Trener 1 har ingen eksamen", () => {
    pathname = "/student/sessions";
    search = "kurs=t1";
    render(
      <StudentShell courses={courses} demoMode userName="Marius Kvale">
        <p>innhold</p>
      </StudentShell>,
    );
    expect(screen.queryAllByRole("link", { name: "Eksamen" })).toHaveLength(0);
  });

  it("kurslærer: samme faner som studenten, men Samlinger der oppmøtet føres", () => {
    pathname = "/teacher";
    search = "";
    render(
      <TeacherShell
        courses={[{ id: "r3", title: "Trener 3" }]}
        userName="Kari Lærer"
      >
        <p>innhold</p>
      </TeacherShell>,
    );
    expect(tabLabels()).toEqual([
      "Hjem",
      "Samlinger",
      "Praksis",
      "Eksamen",
      "Mer",
    ]);
    expect(
      within(tabBar())
        .getByRole("link", { name: "Hjem" })
        .getAttribute("aria-current"),
    ).toBe("page");
  });

  it("kurslærer med to kurs: kursvalg i sidefelt og toppfelt, ?kurs= i menyen", () => {
    pathname = "/teacher/attendance";
    search = "kurs=r2&samling=s1";
    const teacherCourses = [
      { id: "r1", title: "Trener 2 · 2027" },
      { id: "r2", title: "Trener 2 · 2026" },
    ];
    const { container } = render(
      <TeacherShell
        courses={teacherCourses}
        defaultCourseId="r1"
        userName="Tove Tokurs"
      >
        <p>innhold</p>
      </TeacherShell>,
    );
    const chooser = screen.getByRole("navigation", { name: "Kursvalg" });
    const active = within(chooser).getByRole("link", {
      name: "Trener 2 · 2026",
    });
    expect(active.getAttribute("aria-current")).toBe("true");
    // Bytte bevarer seksjonen, men ikke samlingen (den hører til kurset).
    expect(
      within(chooser)
        .getByRole("link", { name: "Trener 2 · 2027" })
        .getAttribute("href"),
    ).toBe("/teacher/attendance?kurs=r1");
    // Menyen bærer valgt kurs videre.
    expect(
      within(tabBar())
        .getByRole("link", { name: "Praksis" })
        .getAttribute("href"),
    ).toBe("/teacher/practice?kurs=r2");
    const mobileButton = container.querySelector(
      'button[data-guide="kursvalg"]',
    );
    expect(mobileButton?.textContent).toContain("Trener 2 · 2026");
  });

  it("kurslærer uten ?kurs=: standardkurset vises, ukjent kurs-id gir ingen tilgang", () => {
    pathname = "/teacher";
    search = "kurs=fremmed";
    render(
      <TeacherShell
        courses={[
          { id: "r1", title: "Trener 1 · Fana GK" },
          { id: "r2", title: "Trener 1 · Oslo GK" },
        ]}
        defaultCourseId="r2"
        userName="Kari Lærer"
      >
        <p>innhold</p>
      </TeacherShell>,
    );
    const chooser = screen.getByRole("navigation", { name: "Kursvalg" });
    expect(
      within(chooser)
        .getByRole("link", { name: "Trener 1 · Oslo GK" })
        .getAttribute("aria-current"),
    ).toBe("true");
  });

  it("kurslærer med mange kurs: aktivt kurs og «Bytt kurs» i sidefeltet", () => {
    pathname = "/teacher/sessions";
    search = "kurs=r5";
    render(
      <TeacherShell
        courses={["r1", "r2", "r3", "r4", "r5"].map((id) => ({
          id,
          title: `Trener 1 · ${id}`,
        }))}
        defaultCourseId="r1"
        userName="Kari Lærer"
      >
        <p>innhold</p>
      </TeacherShell>,
    );
    expect(screen.queryByRole("navigation", { name: "Kursvalg" })).toBeNull();
    expect(
      screen.getByRole("link", { name: "Bytt kurs" }).getAttribute("href"),
    ).toBe("/teacher/courses?kurs=r5");
  });

  it("admin: Oversikt, Kurs, Brukere og Rapporter", () => {
    pathname = "/admin/reports";
    render(
      <AdminShell userName="Ada Admin">
        <p>innhold</p>
      </AdminShell>,
    );
    expect(tabLabels()).toEqual([
      "Oversikt",
      "Kurs",
      "Brukere",
      "Rapporter",
      "Mer",
    ]);
  });
});

describe("bytte mellom administrator og kurslærer", () => {
  it("vises begge veier når samme person har begge rollene", () => {
    pathname = "/admin/courses";
    const { unmount } = render(
      <AdminShell alsoTeacher userName="Ada Admin">
        innhold
      </AdminShell>,
    );
    expect(
      screen.getByRole("link", { name: "Som kurslærer" }).getAttribute("href"),
    ).toBe("/teacher");
    unmount();

    pathname = "/teacher";
    render(
      <TeacherShell alsoAdministrator courses={courses} userName="Ada Admin">
        innhold
      </TeacherShell>,
    );
    expect(
      screen
        .getByRole("link", { name: "Som administrator" })
        .getAttribute("href"),
    ).toBe("/admin");
  });

  it("vises ikke for den som har én rolle", () => {
    pathname = "/admin/courses";
    render(<AdminShell userName="Ada Admin">innhold</AdminShell>);
    expect(screen.queryByRole("link", { name: "Som kurslærer" })).toBeNull();
  });
});
