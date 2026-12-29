import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("next/link", () => ({
  default: ({
    children,
    href,
  }: {
    children: React.ReactNode;
    href: string;
  }) => <a href={href}>{children}</a>,
}));

import { CourseRunFields } from "@/features/courses/CourseRunFields";
import { emptyCourseDraft, type CourseDraft } from "@/features/courses/season";

afterEach(cleanup);

const INSTRUCTORS = [
  { id: "a", name: "Kari Lærer", club: "Oslo GK", levels: [1, 2] },
  { id: "b", name: "Ola Lærer", club: null, levels: [1] },
  { id: "c", name: "Per Lærer", club: null, levels: [3] },
];

const seen: { draft: CourseDraft | null } = { draft: null };

function Harness() {
  const [draft, setDraft] = useState(() => emptyCourseDraft());
  return (
    <CourseRunFields
      currentYear={2026}
      instructors={INSTRUCTORS}
      locations={[{ name: "Oslo GK", address: "Bogstadveien 1" }]}
      onChange={(next) => {
        seen.draft = next;
        setDraft(next);
      }}
      value={draft}
    />
  );
}

describe("CourseRunFields", () => {
  it("foreslår navn fra trinn og kurssted, og sted på samlingene", () => {
    render(<Harness />);
    fireEvent.change(screen.getByLabelText(/^Kurssted/), {
      target: { value: "Oslo GK" },
    });
    expect(seen.draft?.title).toBe("Trener 1 · Oslo GK");
    expect(seen.draft?.sessions.every((s) => s.location === "Oslo GK")).toBe(
      true,
    );
  });

  it("viser kursåret fra startdatoen som neste sesong", () => {
    render(<Harness />);
    fireEvent.change(screen.getByLabelText("Kurset starter"), {
      target: { value: "2027-04-09" },
    });
    expect(screen.getByText(/neste sesong/)).toBeTruthy();
    expect(seen.draft?.endsOn).toBe("2027-04-09");
  });

  it("legger til og fjerner samlinger, og følger trinnets standard", () => {
    render(<Harness />);
    expect(screen.getAllByRole("button", { name: /^Fjern/ })).toHaveLength(3);
    fireEvent.change(screen.getByLabelText(/^Trinn/), {
      target: { value: "T3" },
    });
    expect(screen.getAllByRole("button", { name: /^Fjern/ })).toHaveLength(6);
    fireEvent.click(screen.getByRole("button", { name: "Legg til samling" }));
    expect(seen.draft?.sessions).toHaveLength(7);
    fireEvent.click(screen.getAllByRole("button", { name: /^Fjern/ })[0]);
    expect(seen.draft?.sessions).toHaveLength(6);
  });

  it("lar admin skrive et sted som ikke finnes i registeret", () => {
    render(<Harness />);
    fireEvent.change(screen.getByLabelText(/^Kurssted/), {
      target: { value: "__annet" },
    });
    fireEvent.change(screen.getByLabelText("Navn på nytt kurssted"), {
      target: { value: "Ny GK" },
    });
    expect(seen.draft).toMatchObject({
      locationKey: "",
      locationName: "Ny GK",
    });
    expect(seen.draft?.title).toBe("Trener 1 · Ny GK");
  });

  it("viser kurslærerne på nivået, og beholder bare dem ved bytte", () => {
    render(<Harness />);
    expect(screen.queryByLabelText(/Per Lærer/)).toBeNull();
    fireEvent.click(screen.getByLabelText(/Kari Lærer/));
    fireEvent.click(screen.getByLabelText(/Ola Lærer/));
    expect(seen.draft?.teacherIds).toEqual(["a", "b"]);
    fireEvent.change(screen.getByLabelText("Trinn"), {
      target: { value: "T2" },
    });
    expect(seen.draft?.teacherIds).toEqual(["a"]);
  });
});
