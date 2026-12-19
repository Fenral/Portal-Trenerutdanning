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
      "Pensum",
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

  it("kurslærer: arbeidskøen først, deretter Deltakere, Oppmøte og Praksis", () => {
    pathname = "/teacher";
    render(
      <TeacherShell courseTitle="Trener 3" userName="Kari Lærer">
        <p>innhold</p>
      </TeacherShell>,
    );
    expect(tabLabels()).toEqual([
      "Innleveringer",
      "Deltakere",
      "Oppmøte",
      "Praksis",
      "Mer",
    ]);
    expect(
      within(tabBar())
        .getByRole("link", { name: "Innleveringer" })
        .getAttribute("aria-current"),
    ).toBe("page");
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
