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
  },
  {
    enrollmentId: "22222222-2222-4222-8222-222222222222",
    name: "Jonas Berg",
    plannedMinutes: 420,
    presentMinutes: 420,
    recorded: false,
    absenceNote: null,
  },
  {
    enrollmentId: "33333333-3333-4333-8333-333333333333",
    name: "Nora Nordmann",
    plannedMinutes: 420,
    presentMinutes: 420,
    recorded: false,
    absenceNote: null,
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
      screen.getByRole("button", { name: "Resten til stede (2)" }),
    );
    expect(screen.getByText("3 av 3")).toBeVisible();
    expect(screen.getByText("2 endringer ikke lagret")).toBeVisible();

    // Fravær starter på hele samlingen og kan justeres i timer.
    const nora = rowFor("Nora Nordmann");
    fireEvent.click(within(nora).getByLabelText("Fravær"));
    expect(within(nora).getByLabelText("Timer fravær")).toHaveValue(7);
    fireEvent.click(
      within(nora).getByRole("button", {
        name: "Én time mindre fravær for Nora Nordmann",
      }),
    );
    expect(within(nora).getByLabelText("Timer fravær")).toHaveValue(6);

    const rows = container.querySelectorAll('input[name="rows"]');
    expect(rows).toHaveLength(2);
    expect(
      container.querySelector(
        `input[name="absenceHours.${participants[2].enrollmentId}"]`,
      ),
    ).toHaveValue("6");
    expect(screen.getByRole("button", { name: "Lagre oppmøte" })).toBeEnabled();
  });

  it("locks a session that has not started and says why", () => {
    render(
      <SessionAttendance
        notStartedReason="Samlingen har ikke startet. Oppmøte kan føres fra 7. februar 2027."
        participants={participants}
        returnPath="/teacher/attendance"
        sessionId={sessionId}
        sessionTitle="Samling 5"
      />,
    );
    expect(screen.getByText(/Samlingen har ikke startet/)).toBeVisible();
    expect(screen.queryByRole("button", { name: "Lagre oppmøte" })).toBeNull();
    for (const radio of screen.getAllByLabelText("Til stede")) {
      expect(radio).toBeDisabled();
    }
  });
});
