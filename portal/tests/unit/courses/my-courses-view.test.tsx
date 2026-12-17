import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { CourseNotPublished, MyCourses } from "@/features/courses/MyCourses";
import type { MyCourseCard } from "@/features/courses/my-courses";

// Oppsettet slår ikke på RTLs automatiske opprydding (`globals` er av), så
// uten denne blir forrige tests DOM liggende og «finnes én gang» blir usant.
afterEach(cleanup);

function card(overrides: Partial<MyCourseCard> = {}): MyCourseCard {
  return {
    enrollmentId: "e1",
    courseRunId: "run-1",
    level: 1,
    levelLabel: "Trener 1",
    title: "Trener 1 — Oslo vår 2026",
    meta: "Oslo · 1. feb.–1. nov.",
    status: "active",
    href: "/student/courses/run-1",
    nextEvent: null,
    progress: { percentage: 55, completedCount: 6, totalCount: 11 },
    diploma: null,
    ...overrides,
  };
}

describe("MyCourses", () => {
  it("gir hvert kurs egen «Fortsett» som peker på riktig kurs", () => {
    render(
      <MyCourses
        cards={[
          card({
            nextEvent: {
              kind: "session",
              title: "Samling 3",
              isoDate: "2026-03-14",
              dateLabel: "14. mars",
              urgency: "upcoming",
            },
          }),
          card({
            enrollmentId: "e2",
            courseRunId: "run-2",
            levelLabel: "Trener 2",
            title: "Trener 2 — Bergen høst 2026",
            href: "/student/courses/run-2",
            nextEvent: {
              kind: "deadline",
              title: "Treningsplan del 1",
              isoDate: "2026-03-06",
              dateLabel: "6. mars",
              urgency: "soon",
            },
          }),
        ]}
        firstName="Ingrid"
      />,
    );

    // Handlingene må kunne skilles fra hverandre av en skjermleser.
    expect(
      screen.getByRole("link", { name: "Fortsett i Trener 1 — Oslo vår 2026" }),
    ).toHaveAttribute("href", "/student/courses/run-1");
    expect(
      screen.getByRole("link", {
        name: "Fortsett i Trener 2 — Bergen høst 2026",
      }),
    ).toHaveAttribute("href", "/student/courses/run-2");

    // Status er tekst + symbol, aldri farge alene.
    expect(screen.getByText("Frist nærmer seg")).toBeVisible();
    expect(screen.getByText("Trener 1")).toBeVisible();
    expect(screen.getByText("Trener 2")).toBeVisible();

    // Neste hendelse med dato, i maskinlesbar form.
    const time = screen.getByText("6. mars");
    expect(time).toHaveAttribute("datetime", "2026-03-06");

    expect(
      screen.getByRole("progressbar", {
        name: "Progresjon i Trener 1 — Oslo vår 2026",
      }),
    ).toHaveAttribute("aria-valuenow", "55");
  });

  it("forklarer upublisert kurs i stedet for å vise en feilside", () => {
    render(<CourseNotPublished courseTitle="Trener 2 · 2027" />);

    expect(
      screen.getByRole("heading", {
        level: 1,
        name: "Innholdet er ikke publisert ennå",
      }),
    ).toBeVisible();
    expect(screen.getByText("Trener 2 · 2027")).toBeVisible();
    expect(
      screen.getByRole("link", { name: "Tilbake til Mine kurs" }),
    ).toHaveAttribute("href", "/student/courses");
  });

  it("forklarer tomtilstanden med steg og kontaktvei", () => {
    render(<MyCourses cards={[]} firstName="Petter" />);

    expect(
      screen.getByRole("heading", {
        level: 2,
        name: "Du er ikke tatt opp på noe kurs ennå",
      }),
    ).toBeVisible();
    expect(screen.getByText(/Opptak bekreftes/)).toBeVisible();
    expect(
      screen.getByRole("link", { name: "kurs@golfforbundet.no" }),
    ).toHaveAttribute("href", "mailto:kurs@golfforbundet.no");
  });

  it("viser fullført kurs med status og lenke til diplomet", () => {
    render(
      <MyCourses
        cards={[
          card({
            status: "completed",
            title: "Trener 1 — Oslo vår 2025",
            diploma: {
              certificateNumber: "T1-2025-0341",
              completedOnLabel: "14. juni 2025",
              href: "/student/certificates",
            },
          }),
        ]}
        firstName="Ingrid"
      />,
    );

    const completed = screen
      .getByRole("heading", { level: 2, name: "Trener 1 — Oslo vår 2025" })
      .closest("article") as HTMLElement;

    expect(within(completed).getByText("Fullført")).toBeVisible();
    expect(
      within(completed).getByText(
        "Fullført 14. juni 2025 · Diplomnr. T1-2025-0341",
      ),
    ).toBeVisible();
    expect(
      screen.getByRole("link", {
        name: "Se diplomet for Trener 1 — Oslo vår 2025",
      }),
    ).toHaveAttribute("href", "/student/certificates");
  });
});
