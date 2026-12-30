import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { SessionAttendance } from "@/app/teacher/sessions/session-attendance";

afterEach(cleanup);

const sessionId = "44444444-4444-4444-8444-444444444444";

const participants = [
  {
    enrollmentId: "11111111-1111-4111-8111-111111111111",
    name: "Kari Ferdig",
    club: "Fana GK",
    plannedMinutes: 420,
    presentMinutes: 420,
    recorded: true,
    absenceNote: null,
    caughtUpAt: null,
  },
  {
    enrollmentId: "22222222-2222-4222-8222-222222222222",
    name: "Jonas Berg",
    plannedMinutes: 420,
    presentMinutes: 420,
    recorded: false,
    absenceNote: null,
    caughtUpAt: null,
  },
  {
    enrollmentId: "33333333-3333-4333-8333-333333333333",
    name: "Nora Nordmann",
    plannedMinutes: 420,
    presentMinutes: 420,
    recorded: false,
    absenceNote: null,
    caughtUpAt: null,
  },
];

function rowFor(name: string) {
  return screen.getByText(name).closest("li") as HTMLElement;
}

describe("SessionAttendance", () => {
  it("marks the rest present and saves every changed row with one button", () => {
    const { container } = render(
      <SessionAttendance
        participants={participants}
        returnPath="/teacher/attendance"
        sessionId={sessionId}
        sessionStartsAt="2026-09-20T07:00:00Z"
        sessionTitle="Samling 4"
      />,
    );

    expect(screen.getByText("1 av 3")).toBeVisible();
    fireEvent.click(
      screen.getByRole("button", { name: "Resten møtt: før som til stede" }),
    );
    expect(screen.getByText("3 av 3")).toBeVisible();
    expect(screen.getByText("2 endringer ikke lagret")).toBeVisible();

    // Fravær starter på hele samlingen; timeplanen vises med en gang, og
    // markerte timer blir fraværet.
    const nora = rowFor("Nora Nordmann");
    fireEvent.click(within(nora).getByLabelText("Fravær"));
    expect(
      within(nora).getByText(/Fravær hele samlingen \(7 t\)/),
    ).toBeVisible();
    expect(within(nora).queryByLabelText("Timer fravær")).toBeNull();
    const schedule = within(nora).getByRole("group", {
      name: "Timeplan: marker timene med fravær",
    });
    fireEvent.click(within(schedule).getByRole("button", { name: "09–10" }));
    fireEvent.click(within(schedule).getByRole("button", { name: "13–14" }));
    expect(within(nora).getByText("2 av 7 t fravær")).toBeVisible();

    const rows = container.querySelectorAll('input[name="rows"]');
    expect(rows).toHaveLength(2);
    expect(
      container.querySelector(
        `input[name="absenceHours.${participants[2].enrollmentId}"]`,
      ),
    ).toHaveValue("2");
    expect(
      container.querySelector(
        `input[name="absenceNote.${participants[2].enrollmentId}"]`,
      ),
    ).toHaveValue("09–10, 13–14");
    expect(screen.getByRole("button", { name: "Lagre" })).toBeEnabled();
  });

  it("lets the teacher record a session that has not started yet", () => {
    // Deltakere kan ha tatt samlingen et annet sted som gikk tidligere.
    render(
      <SessionAttendance
        participants={participants}
        returnPath="/teacher/attendance"
        sessionId={sessionId}
        sessionStartsAt="2099-02-07T08:00:00Z"
        sessionTitle="Samling 5"
      />,
    );
    expect(screen.queryByText(/ikke startet/i)).toBeNull();
    expect(screen.getByRole("button", { name: "Lagre" })).toBeVisible();
    for (const radio of screen.getAllByLabelText("Til stede")) {
      expect(radio).toBeEnabled();
    }
  });
});
