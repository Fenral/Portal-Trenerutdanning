import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { ParticipantAttendanceView } from "@/app/teacher/participants/[enrollmentId]/attendance-editor";

afterEach(cleanup);

function participantWith(presentMinutes: number) {
  return {
    courseTitle: "Trener 1",
    studentName: "Selma Student",
    clubName: "IL Test",
    sessions: [
      {
        id: "session-1",
        title: "Samling 1",
        startsAt: "2026-01-10T17:00:00Z",
        slotStart: "2026-01-10T17:00:00Z",
        plannedMinutes: 600,
        presentMinutes,
        recorded: true,
        absenceNote: null,
        caughtUpAt: null,
      },
    ],
  } as const;
}

describe("attendance status text", () => {
  it("states in text that the requirement is met, not color alone", () => {
    render(
      <ParticipantAttendanceView
        enrollmentId="enrollment-1"
        learning={[]}
        participant={participantWith(600)}
      />,
    );

    expect(screen.getByText(/krav oppfylt/i)).toBeVisible();
  });

  it("states in text that attendance is below the requirement", () => {
    render(
      <ParticipantAttendanceView
        enrollmentId="enrollment-1"
        learning={[]}
        participant={participantWith(0)}
      />,
    );

    expect(screen.getByText(/under kravet/i)).toBeVisible();
  });
});

describe("one save for all sessions", () => {
  const participant = {
    courseTitle: "Trener 3",
    studentName: "Selma Student",
    clubName: "IL Test",
    sessions: [
      {
        id: "11111111-1111-4111-8111-111111111111",
        title: "Samling 1",
        startsAt: "2026-02-15T08:00:00Z",
        slotStart: "2026-02-15T08:00:00Z",
        plannedMinutes: 420,
        presentMinutes: 420,
        recorded: false,
        absenceNote: null,
        caughtUpAt: null,
      },
      {
        id: "22222222-2222-4222-8222-222222222222",
        title: "Samling 5",
        startsAt: "2099-02-07T08:00:00Z",
        slotStart: "2099-02-07T08:00:00Z",
        plannedMinutes: 420,
        presentMinutes: 420,
        recorded: false,
        absenceNote: null,
        caughtUpAt: null,
      },
    ],
  } as const;

  it("has one save button, enabled only after a change, and leaves future sessions open", () => {
    const { container } = render(
      <ParticipantAttendanceView
        enrollmentId="33333333-3333-4333-8333-333333333333"
        learning={[]}
        participant={participant}
      />,
    );

    const save = screen.getByRole("button", { name: "Lagre" });
    expect(save).toBeDisabled();
    expect(screen.getAllByRole("button", { name: /Lagre/ })).toHaveLength(1);

    const future = screen.getByRole("article", { name: "Samling 5" });
    expect(within(future).getByLabelText("Til stede")).toBeEnabled();
    expect(within(future).queryByText(/ikke startet/i)).toBeNull();

    const first = screen.getByRole("article", { name: "Samling 1" });
    fireEvent.click(within(first).getByLabelText("Til stede"));
    expect(save).toBeEnabled();
    expect(screen.getByText("1 samling ikke lagret")).toBeVisible();
    expect(
      container.querySelectorAll('input[type="hidden"][name="rows"]'),
    ).toHaveLength(1);
  });
});
